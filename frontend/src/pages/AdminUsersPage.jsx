import { useCallback, useEffect, useState } from 'react';
import { Trash2, UserCheck, UserPlus, UserX, Users } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import ConfirmModal from '../components/ConfirmModal';
import StatusBadge from '../components/StatusBadge';

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'operator', department: 'Water Operations' });
  const [modalState, setModalState] = useState({ open: false, type: '', targetUser: null });
  const [processing, setProcessing] = useState(false);
  const [modalError, setModalError] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(() => {
    api
      .get('/auth/users')
      .then((res) => setUsers(res.data))
      .catch((err) => setError(err.response?.data?.error || 'Failed to load users'));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      const { data } = await api.post('/auth/users', form);
      setForm({ name: '', email: '', password: '', role: 'operator', department: 'Water Operations' });
      setSuccess(`Account created for ${data.user.email} (${data.user.role}).`);
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create user');
    }
  };

  const handleUpdateRole = async (id, role) => {
    setError('');
    setSuccess('');
    try {
      await api.put(`/auth/users/${id}/role`, { role });
      setSuccess('User role updated successfully.');
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update role');
    }
  };

  const openActionModal = (type, targetUser) => {
    setModalError('');
    setModalState({ open: true, type, targetUser });
  };

  const confirmModalAction = async () => {
    const { type, targetUser } = modalState;
    if (!targetUser || processing) return;
    setProcessing(true);
    setModalError('');
    setError('');
    setSuccess('');

    try {
      if (type === 'toggle') {
        const nextActive = !targetUser.isActive;
        await api.put(`/auth/users/${targetUser.id}/role`, { isActive: nextActive });
        setSuccess(
          nextActive
            ? `User ${targetUser.email} activated.`
            : `User ${targetUser.email} deactivated and active sessions invalidated.`
        );
      } else if (type === 'delete') {
        const { data } = await api.delete(`/auth/users/${targetUser.id}`);
        setSuccess(data.message || `User ${targetUser.email} removed.`);
      }
      setModalState({ open: false, type: '', targetUser: null });
      load();
    } catch (err) {
      const msg = err.response?.data?.error || 'Operation failed.';
      setModalError(msg);
      setError(msg);
    } finally {
      setProcessing(false);
    }
  };

  const activeAdminsCount = users.filter((u) => u.role === 'admin' && u.isActive).length;

  return (
    <div>
      {error && <div className="error-banner">{error}</div>}
      {success && <div className="success-banner">{success}</div>}

      <div className="card card-spaced">
        <div className="card-title">
          <span className="card-title-group">
            <UserPlus size={17} color="var(--cyan)" /> Create Staff / User Account
          </span>
        </div>
        <form onSubmit={handleCreateUser} className="form-grid">
          <div className="field">
            <label htmlFor="adm-name">Full Name</label>
            <input id="adm-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Technician Name" />
          </div>
          <div className="field">
            <label htmlFor="adm-email">Email</label>
            <input id="adm-email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="tech@waternet.local" />
          </div>
          <div className="field">
            <label htmlFor="adm-pw">Password</label>
            <input id="adm-pw" type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Min. 8 chars" />
          </div>
          <div className="field">
            <label htmlFor="adm-role">Role</label>
            <select id="adm-role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              <option value="operator">Network Operator</option>
              <option value="technician">Maintenance Technician</option>
              <option value="admin">Administrator</option>
              <option value="citizen">Citizen</option>
            </select>
          </div>
          <div className="field field-end">
            <button type="submit" className="btn btn-primary">Create Account</button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="card-title">
          <span className="card-title-group">
            <Users size={18} color="var(--cyan)" /> User & Role Management ({users.length})
          </span>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Current Role</th>
                <th>Status</th>
                <th>Change Role</th>
                <th className="col-actions">Account Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const isSelf = currentUser?.id === u.id;
                const isLastActiveAdmin = u.role === 'admin' && u.isActive && activeAdminsCount <= 1;
                return (
                  <tr key={u.id}>
                    <td className="cell-strong">{u.name}</td>
                    <td>{u.email}</td>
                    <td><StatusBadge value={u.role} /></td>
                    <td><StatusBadge value={u.isActive ? 'active' : 'inactive'} /></td>
                    <td>
                      <select
                        aria-label={`Change role for ${u.email}`}
                        value={u.role}
                        disabled={isLastActiveAdmin}
                        onChange={(e) => handleUpdateRole(u.id, e.target.value)}
                        style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 6, padding: '0.35rem 0.5rem' }}
                      >
                        <option value="admin">Admin</option>
                        <option value="operator">Network Operator</option>
                        <option value="technician">Maintenance Technician</option>
                        <option value="citizen">Citizen</option>
                        <option value="engineer">Engineer</option>
                        <option value="viewer">Viewer</option>
                      </select>
                    </td>
                    <td className="col-actions">
                      <div className="table-actions">
                        <button
                          type="button"
                          className={`btn btn-sm ${u.isActive ? 'btn-secondary' : 'btn-primary'}`}
                          disabled={processing || (u.isActive && (isSelf || isLastActiveAdmin))}
                          title={
                            isSelf
                              ? 'Cannot deactivate your own account'
                              : isLastActiveAdmin
                                ? 'Cannot deactivate the last active administrator'
                                : u.isActive
                                  ? 'Deactivate user'
                                  : 'Activate user'
                          }
                          onClick={() => openActionModal('toggle', u)}
                        >
                          {u.isActive ? (
                            <>
                              <UserX size={13} /> Deactivate
                            </>
                          ) : (
                            <>
                              <UserCheck size={13} /> Activate
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={processing || isSelf || isLastActiveAdmin}
                          title={
                            isSelf
                              ? 'Cannot delete your own account'
                              : isLastActiveAdmin
                                ? 'Cannot delete the last active administrator'
                                : 'Delete user'
                          }
                          onClick={() => openActionModal('delete', u)}
                        >
                          <Trash2 size={13} /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        isOpen={modalState.open}
        title={
          modalState.type === 'delete'
            ? 'Delete User Account?'
            : modalState.targetUser?.isActive
              ? 'Deactivate User Account?'
              : 'Activate User Account?'
        }
        subjectLabel="User"
        subjectName={modalState.targetUser ? `${modalState.targetUser.name} (${modalState.targetUser.email})` : ''}
        warningText={
          modalState.type === 'delete'
            ? 'If this user has historical incidents, complaints, or readings, the account will be safely archived to preserve historical records. Otherwise it will be permanently deleted.'
            : modalState.targetUser?.isActive
              ? 'Deactivating this account immediately invalidates active sessions and prevents login while preserving historical records.'
              : 'Activating this account will allow the user to sign in again.'
        }
        confirmLabel={
          modalState.type === 'delete'
            ? 'Delete User'
            : modalState.targetUser?.isActive
              ? 'Deactivate User'
              : 'Activate User'
        }
        loading={processing}
        error={modalError}
        onConfirm={confirmModalAction}
        onCancel={() => {
          if (!processing) setModalState({ open: false, type: '', targetUser: null });
        }}
      />
    </div>
  );
}
