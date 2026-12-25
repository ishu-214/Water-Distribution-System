const { Notification } = require('../models');
const { emitDataChange } = require('../services/syncEvents');

async function listNotifications(req, res, next) {
  try {
    const filter = {
      $or: [{ recipientId: req.user._id }, { targetRoles: req.user.role }],
      deletedBy: { $ne: req.user._id },
    };

    const notifications = await Notification.find(filter).sort({ createdAt: -1 }).limit(50);
    const items = notifications.map((n) => ({
      ...n.toObject(),
      isRead: n.readBy.some((id) => id.toString() === req.user._id.toString()),
    }));

    const unreadCount = items.filter((n) => !n.isRead).length;
    res.json({ unreadCount, notifications: items });
  } catch (err) {
    next(err);
  }
}

async function markAsRead(req, res, next) {
  try {
    const notif = await Notification.findOneAndUpdate(
      {
        _id: req.params.id,
        $or: [{ recipientId: req.user._id }, { targetRoles: req.user.role }],
        deletedBy: { $ne: req.user._id },
      },
      { $addToSet: { readBy: req.user._id } },
      { new: true }
    );
    if (!notif) return res.status(404).json({ error: 'Notification not found' });
    res.json({ message: 'Notification marked as read' });
  } catch (err) {
    next(err);
  }
}

async function markAllRead(req, res, next) {
  try {
    await Notification.updateMany(
      {
        $or: [{ recipientId: req.user._id }, { targetRoles: req.user.role }],
        deletedBy: { $ne: req.user._id },
      },
      { $addToSet: { readBy: req.user._id } }
    );
    res.json({ message: 'All notifications marked as read' });
  } catch (err) {
    next(err);
  }
}

async function deleteAllNotifications(req, res, next) {
  try {
    const [directResult, sharedResult] = await Promise.all([
      Notification.deleteMany({
        recipientId: req.user._id,
        $or: [{ targetRoles: { $exists: false } }, { targetRoles: { $size: 0 } }],
      }),
      Notification.updateMany(
        {
          targetRoles: req.user.role,
          deletedBy: { $ne: req.user._id },
        },
        { $addToSet: { deletedBy: req.user._id, readBy: req.user._id } }
      ),
    ]);

    const deletedCount = (directResult.deletedCount || 0) + (sharedResult.modifiedCount || 0);
    emitDataChange('notifications', 'delete_all', null, { recipientId: req.user._id });
    res.json({
      message: deletedCount > 0 ? 'All your notifications have been deleted.' : 'No notifications to delete.',
      deletedCount,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { listNotifications, markAsRead, markAllRead, deleteAllNotifications };
