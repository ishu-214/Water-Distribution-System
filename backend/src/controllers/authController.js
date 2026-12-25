const {
  User,
  SecurityAuditLog,
  Incident,
  CitizenComplaint,
  SensorReading,
  Report,
  LeakageAlert,
} = require('../models');
const { signToken, hashToken } = require('../middleware/auth');
const { logAudit } = require('../services/auditService');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PUBLIC_ROLES = ['admin', 'operator', 'technician', 'citizen'];
const ALL_ROLES = ['admin', 'operator', 'technician', 'citizen', 'engineer', 'viewer'];

function setSessionCookie(res, token) {
  res.cookie('wl_session', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/api',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function sanitizeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    department: user.department,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

async function register(req, res, next) {
  try {
    const { name, email, password, role, department } = req.body || {};

    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
      return res.status(400).json({ error: 'Name must be between 2 and 100 characters' });
    }

    if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
      return res.status(400).json({ error: 'Please provide a valid email address' });
    }

    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 8 and 128 characters' });
    }

    if (role !== undefined && !PUBLIC_ROLES.includes(role)) {
      return res.status(400).json({ error: 'Public registration only supports admin, operator, technician, or citizen roles' });
    }

    const assignedRole = PUBLIC_ROLES.includes(role) ? role : 'operator';

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.exists({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ error: 'Email is already registered' });
    }

    const defaultDepartmentByRole = {
      citizen: 'Citizen Portal',
      technician: 'Field Maintenance',
      admin: 'System Administration',
      operator: 'Water Operations',
    };

    const user = new User({
      name: name.trim(),
      email: normalizedEmail,
      password,
      role: assignedRole,
      department:
        typeof department === 'string' && department.trim()
          ? department.trim()
          : defaultDepartmentByRole[assignedRole] || 'Water Operations',
    });

    const token = signToken(user);
    user.activeTokenHash = hashToken(token);
    user.lastLoginAt = new Date();
    await user.save();

    await logAudit({
      req,
      user,
      action: 'register',
      module: 'auth',
      recordId: user._id,
      newState: { email: user.email, role: user.role },
    });

    setSessionCookie(res, token);
    res.status(201).json({ token, user: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase(), isDeleted: { $ne: true } }).select('+password +activeTokenHash');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (!user.isActive) {
      return res.status(403).json({ error: 'Account is deactivated' });
    }

    const token = signToken(user);
    user.activeTokenHash = hashToken(token);
    user.lastLoginAt = new Date();
    await user.save();

    await logAudit({
      req,
      user,
      action: 'login',
      module: 'auth',
      recordId: user._id,
    });

    setSessionCookie(res, token);
    res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
}

async function logout(req, res, next) {
  try {
    await User.findByIdAndUpdate(req.user._id, {
      $inc: { tokenVersion: 1 },
      $unset: { activeTokenHash: 1 },
    });
    await logAudit({ req, action: 'logout', module: 'auth', recordId: req.user._id });
    res.clearCookie('wl_session', { path: '/api', httpOnly: true, sameSite: 'lax' });
    res.json({ message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
}

async function me(req, res) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    setSessionCookie(res, authHeader.slice(7).trim());
  }
  res.json({ user: sanitizeUser(req.user) });
}

async function listUsers(req, res, next) {
  try {
    const users = await User.find({ isDeleted: { $ne: true } }).sort({ createdAt: -1 });
    res.json(users.map(sanitizeUser));
  } catch (err) {
    next(err);
  }
}

async function listTechnicians(req, res, next) {
  try {
    const technicians = await User.find({ role: 'technician', isActive: true, isDeleted: { $ne: true } }).sort({ name: 1 });
    res.json(technicians.map(sanitizeUser));
  } catch (err) {
    next(err);
  }
}

async function updateUserRole(req, res, next) {
  try {
    const { role, isActive } = req.body || {};
    const existing = await User.findOne({ _id: req.params.id, isDeleted: { $ne: true } });
    if (!existing) return res.status(404).json({ error: 'User not found' });

    const updates = {};
    if (role !== undefined) {
      if (!ALL_ROLES.includes(role)) {
        return res.status(400).json({ error: 'Invalid role value' });
      }
      updates.role = role;
    }
    if (isActive !== undefined) {
      if (typeof isActive !== 'boolean') {
        return res.status(400).json({ error: 'isActive must be a boolean' });
      }
      if (!isActive && existing._id.toString() === req.user._id.toString()) {
        return res.status(400).json({ error: 'You cannot deactivate your own administrator account' });
      }
      updates.isActive = isActive;
    }

    const willRemoveAdmin =
      existing.role === 'admin' &&
      existing.isActive &&
      ((updates.role !== undefined && updates.role !== 'admin') || updates.isActive === false);

    if (willRemoveAdmin) {
      const activeAdmins = await User.countDocuments({ role: 'admin', isActive: true, isDeleted: { $ne: true } });
      if (activeAdmins <= 1) {
        return res.status(400).json({ error: 'Cannot deactivate or demote the last active administrator' });
      }
    }

    const updated = await User.findByIdAndUpdate(
      req.params.id,
      { $set: updates, $inc: { tokenVersion: 1 }, $unset: { activeTokenHash: 1 } },
      { new: true, runValidators: true }
    );

    const actionName =
      isActive !== undefined && role === undefined
        ? isActive
          ? 'activate_user'
          : 'deactivate_user'
        : 'update_user_role';

    await Promise.all([
      logAudit({
        req,
        action: actionName,
        module: 'users',
        recordId: updated._id,
        previousState: { role: existing.role, isActive: existing.isActive },
        newState: { role: updated.role, isActive: updated.isActive },
      }),
      SecurityAuditLog.create({
        actorId: req.user._id,
        actorEmail: req.user.email,
        actorRole: req.user.role,
        action: actionName,
        targetId: String(updated._id),
        details: {
          targetEmail: updated.email,
          previous: { role: existing.role, isActive: existing.isActive },
          next: { role: updated.role, isActive: updated.isActive },
        },
        ip: req.ip,
      }),
    ]);

    res.json({ message: 'User updated', user: sanitizeUser(updated) });
  } catch (err) {
    next(err);
  }
}

async function deleteUser(req, res, next) {
  try {
    const existing = await User.findOne({ _id: req.params.id, isDeleted: { $ne: true } });
    if (!existing) return res.status(404).json({ error: 'User not found' });

    if (existing._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ error: 'You cannot delete your own administrator account' });
    }

    if (existing.role === 'admin' && existing.isActive) {
      const activeAdmins = await User.countDocuments({ role: 'admin', isActive: true, isDeleted: { $ne: true } });
      if (activeAdmins <= 1) {
        return res.status(400).json({ error: 'Cannot delete the last active administrator' });
      }
    }

    const [hasIncidents, hasComplaints, hasReadings, hasReports, hasAlerts] = await Promise.all([
      Incident.exists({ $or: [{ createdBy: existing._id }, { assignedTechnicianId: existing._id }, { verifiedBy: existing._id }] }),
      CitizenComplaint.exists({ citizenId: existing._id }),
      SensorReading.exists({ recordedBy: existing._id }),
      Report.exists({ generatedBy: existing._id }),
      LeakageAlert.exists({ $or: [{ acknowledgedBy: existing._id }, { verifiedBy: existing._id }, { resolvedBy: existing._id }] }),
    ]);

    const hasHistory = Boolean(hasIncidents || hasComplaints || hasReadings || hasReports || hasAlerts);
    let deletionMode = 'hard';

    if (hasHistory) {
      deletionMode = 'soft';
      await User.findByIdAndUpdate(existing._id, {
        $set: {
          isActive: false,
          isDeleted: true,
          deletedAt: new Date(),
          email: `deleted_${existing._id}@deleted.local`,
        },
        $inc: { tokenVersion: 1 },
        $unset: { activeTokenHash: 1 },
      });
    } else {
      await User.findByIdAndDelete(existing._id);
    }

    await Promise.all([
      logAudit({
        req,
        action: 'delete_user',
        module: 'users',
        recordId: existing._id,
        previousState: { email: existing.email, role: existing.role, isActive: existing.isActive },
        newState: { deletionMode },
      }),
      SecurityAuditLog.create({
        actorId: req.user._id,
        actorEmail: req.user.email,
        actorRole: req.user.role,
        action: 'delete_user',
        targetId: String(existing._id),
        details: { targetEmail: existing.email, targetRole: existing.role, deletionMode },
        ip: req.ip,
      }),
    ]);

    res.json({
      message:
        deletionMode === 'soft'
          ? `User ${existing.email} deactivated & archived (historical records preserved).`
          : `User ${existing.email} deleted permanently.`,
      deletionMode,
    });
  } catch (err) {
    next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    const { name } = req.body || {};
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
      return res.status(400).json({ error: 'Full name must be between 2 and 100 characters' });
    }

    const prevName = req.user.name;
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { name: name.trim() },
      { new: true, runValidators: true }
    );
    if (!user) return res.status(404).json({ error: 'User not found' });

    await logAudit({
      req,
      action: 'update_profile',
      module: 'settings',
      recordId: user._id,
      previousState: { name: prevName },
      newState: { name: user.name },
    });

    res.json({ message: 'Profile updated successfully', user: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword, confirmNewPassword } = req.body || {};

    if (!currentPassword || !newPassword || !confirmNewPassword) {
      return res.status(400).json({ error: 'All password fields are required' });
    }
    if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128) {
      return res.status(400).json({ error: 'New password must be between 8 and 128 characters' });
    }
    if (newPassword !== confirmNewPassword) {
      return res.status(400).json({ error: 'New password and confirmation do not match' });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user) return res.status(404).json({ error: 'User not found' });

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    user.password = newPassword;
    await user.save();

    await logAudit({
      req,
      action: 'change_password',
      module: 'settings',
      recordId: user._id,
    });

    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    next(err);
  }
}

async function createUserByAdmin(req, res, next) {
  try {
    const { name, email, password, role, department } = req.body || {};
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
      return res.status(400).json({ error: 'Name must be between 2 and 100 characters' });
    }
    if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
      return res.status(400).json({ error: 'Please provide a valid email address' });
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 8 and 128 characters' });
    }
    if (!ALL_ROLES.includes(role)) {
      return res.status(400).json({ error: 'Invalid role value' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (await User.exists({ email: normalizedEmail })) {
      return res.status(409).json({ error: 'Email is already registered' });
    }

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
      role,
      department: typeof department === 'string' && department.trim() ? department.trim() : 'Water Operations',
    });

    await logAudit({
      req,
      action: 'admin_create_user',
      module: 'users',
      recordId: user._id,
      newState: { email: user.email, role: user.role },
    });

    res.status(201).json({ message: 'User account created', user: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  register,
  login,
  logout,
  me,
  listUsers,
  listTechnicians,
  createUserByAdmin,
  updateUserRole,
  deleteUser,
  updateProfile,
  changePassword,
};
