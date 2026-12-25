const { Notification, User } = require('../models');
const { emitDataChange } = require('./syncEvents');
const { sendEmailNotification } = require('./emailService');

async function createNotification({
  recipientId = null,
  targetRoles = [],
  type,
  title,
  message,
  module,
  relatedId = null,
  sendEmail = false,
}) {
  try {
    const notif = await Notification.create({
      recipientId: recipientId || undefined,
      targetRoles,
      type,
      title,
      message,
      module,
      relatedId: relatedId ? String(relatedId) : undefined,
    });

    emitDataChange('notifications', 'create', notif._id, { recipientId, targetRoles });

    if (sendEmail && recipientId) {
      const user = await User.findById(recipientId).select('email');
      if (user?.email) {
        await sendEmailNotification({
          to: user.email,
          subject: title,
          text: message,
          dedupKey: `${type}:${recipientId}:${relatedId || ''}`,
        });
      }
    }

    return notif;
  } catch (err) {
    console.error('[NotificationService] Failed to create notification:', err.message);
    return null;
  }
}

module.exports = { createNotification };
