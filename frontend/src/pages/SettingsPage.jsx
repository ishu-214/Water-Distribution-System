import { useState } from 'react';
import { KeyRound, Save, User as UserIcon } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function SettingsPage() {
  const { user, updateProfileUser } = useAuth();

  const [name, setName] = useState(user?.name || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmNewPassword: '',
  });
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setProfileError('');
    setProfileSuccess('');

    if (name.trim().length < 2) {
      setProfileError('Full name must be at least 2 characters.');
      return;
    }

    setProfileSaving(true);
    try {
      const { data } = await api.put('/auth/profile', { name: name.trim() });
      updateProfileUser(data.user);
      setName(data.user.name);
      setProfileSuccess(data.message || 'Profile updated successfully.');
    } catch (err) {
      setProfileError(err.response?.data?.error || 'Failed to update profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleProfileCancel = () => {
    setName(user?.name || '');
    setProfileError('');
    setProfileSuccess('');
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');

    if (pwForm.newPassword.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmNewPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }

    setPwSaving(true);
    try {
      const { data } = await api.put('/auth/password', pwForm);
      setPwForm({ currentPassword: '', newPassword: '', confirmNewPassword: '' });
      setPwSuccess(data.message || 'Password updated successfully.');
    } catch (err) {
      setPwError(err.response?.data?.error || 'Failed to update password.');
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">Account Settings</h1>
          <p className="page-subtitle">
            LEAKVISION ML &mdash; Manage your profile and security credentials
          </p>
        </div>
      </header>

      <div className="grid-2">
        <section className="card" aria-label="Profile Settings">
          <div className="card-title">
            <span className="card-title-group">
              <UserIcon size={18} color="var(--cyan)" /> Profile Settings
            </span>
          </div>

          {profileError && <div className="error-banner">{profileError}</div>}
          {profileSuccess && <div className="success-banner">{profileSuccess}</div>}

          <form onSubmit={handleProfileSave} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="field">
              <label htmlFor="settings-name">Full Name</label>
              <input
                id="settings-name"
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="settings-email">Email Address (Read-only)</label>
              <input
                id="settings-email"
                type="email"
                readOnly
                disabled
                value={user?.email || ''}
                style={{ opacity: 0.72, cursor: 'not-allowed' }}
              />
            </div>

            <div className="header-actions" style={{ marginTop: '0.25rem' }}>
              <button type="submit" className="btn btn-primary" disabled={profileSaving}>
                <Save size={15} /> {profileSaving ? 'Saving...' : 'Save Changes'}
              </button>
              <button type="button" className="btn btn-secondary" disabled={profileSaving} onClick={handleProfileCancel}>
                Cancel
              </button>
            </div>
          </form>
        </section>

        <section className="card" aria-label="Change Password">
          <div className="card-title">
            <span className="card-title-group">
              <KeyRound size={18} color="var(--primary)" /> Change Password
            </span>
          </div>

          {pwError && <div className="error-banner">{pwError}</div>}
          {pwSuccess && <div className="success-banner">{pwSuccess}</div>}

          <form onSubmit={handlePasswordSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="field">
              <label htmlFor="pw-current">Current Password</label>
              <input
                id="pw-current"
                type="password"
                required
                autoComplete="current-password"
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
              />
            </div>

            <div className="field">
              <label htmlFor="pw-new">New Password</label>
              <input
                id="pw-new"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={pwForm.newPassword}
                onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
              />
            </div>

            <div className="field">
              <label htmlFor="pw-confirm">Confirm New Password</label>
              <input
                id="pw-confirm"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={pwForm.confirmNewPassword}
                onChange={(e) => setPwForm({ ...pwForm, confirmNewPassword: e.target.value })}
              />
            </div>

            <div>
              <button type="submit" className="btn btn-primary" disabled={pwSaving}>
                <KeyRound size={15} /> {pwSaving ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
