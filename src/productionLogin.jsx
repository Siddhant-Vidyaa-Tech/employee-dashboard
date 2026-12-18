import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import LoginPage from './components/LoginPage';
import AccountActionPage from './components/AccountActionPage';
import EmployeeHRModule from './components/EmployeeHRModule';
import ProjectManagementModule from './components/ProjectManagementModule';
import { api, ApiError } from './lib/apiClient';

const VALID_ROLES = new Set(['Admin', 'HR', 'Project Manager', 'QC', 'Employee']);

function readAccountActionFromLocation() {
  const route = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  const kind = route === '/accept-invitation'
    ? 'invitation'
    : route === '/reset-password'
      ? 'reset'
      : null;
  if (!kind) return null;

  const token = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('token') || '';
  window.history.replaceState(null, '', window.location.pathname);
  return { kind, token };
}

function ProductionLogin() {
  const [accountAction, setAccountAction] = useState(readAccountActionFromLocation);
  const [status, setStatus] = useState('checking');
  const [user, setUser] = useState(null);
  const [workspace, setWorkspace] = useState('people');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const establishedSession = useRef(false);

  const acceptUser = useCallback((candidate) => {
    const sessionUser = candidate?.user || candidate;
    if (!sessionUser || !VALID_ROLES.has(sessionUser.role)) {
      throw new ApiError('The server returned an invalid account response.', { code: 'INVALID_USER' });
    }
    establishedSession.current = true;
    setUser(sessionUser);
    setWorkspace(sessionUser.role === 'Project Manager' ? 'projects' : 'people');
    setStatus('authenticated');
    setPassword('');
  }, []);

  useEffect(() => {
    if (accountAction) return undefined;
    let active = true;
    const onUnauthorized = () => {
      if (!active) return;
      const wasAuthenticated = establishedSession.current;
      establishedSession.current = false;
      setUser(null);
      setPassword('');
      setStatus('unauthenticated');
      if (wasAuthenticated) setError('Your session expired. Please sign in again.');
    };
    window.addEventListener('auth:unauthorized', onUnauthorized);

    api.get('/api/v1/auth/me')
      .then((result) => { if (active) acceptUser(result); })
      .catch((requestError) => {
        if (!active) return;
        establishedSession.current = false;
        setUser(null);
        setStatus('unauthenticated');
        if (!(requestError instanceof ApiError && requestError.status === 401)) {
          setError('We could not check your session. Confirm the server is available and try again.');
        }
      });

    return () => {
      active = false;
      window.removeEventListener('auth:unauthorized', onUnauthorized);
    };
  }, [acceptUser, accountAction]);

  useEffect(() => {
    if (status !== 'authenticated') return undefined;
    const timer = window.setInterval(() => {
      api.get('/api/v1/auth/me').then(acceptUser).catch(() => {});
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [status, acceptUser]);

  const handleLogin = async () => {
    setError('');
    setNotice('');
    if (!email.trim() || !password) {
      setError('Enter your work email and password to continue.');
      return;
    }
    setStatus('submitting');
    try {
      acceptUser(await api.post('/api/v1/auth/login', { email: email.trim(), password }));
      setEmail('');
    } catch (requestError) {
      setStatus('unauthenticated');
      setPassword('');
      setError(requestError instanceof ApiError && requestError.status === 401
        ? 'The email or password was not accepted.'
        : requestError?.message || 'Sign in could not be completed. Please try again.');
    }
  };

  const handleAccountAction = async ({ token, email: invitedEmail, password: newAccountPassword }) => {
    if (accountAction?.kind === 'invitation') {
      await api.post('/api/v1/auth/invitations/accept', {
        token,
        email: invitedEmail,
        password: newAccountPassword,
      });
    } else {
      await api.post('/api/v1/auth/password/reset/complete', {
        token,
        password: newAccountPassword,
      });
    }
    // Clear the reset/invitation token from memory immediately after successful reset
    // (M3-06-09: sensitive token held in memory only for the minimum necessary period).
    setAccountAction((prev) => (prev ? { ...prev, token: '' } : null));
  };

  const returnToSignIn = (completed = false) => {
    window.history.replaceState(null, '', '/');
    setAccountAction(null);
    if (completed) {
      setNotice(accountAction?.kind === 'invitation'
        ? 'Invitation accepted. Sign in with your invited email and new password.'
        : 'Password updated. Sign in again with your new password.');
    }
  };

  const handleChangePassword = async (event) => {
    event.preventDefault();
    setError('');
    if (newPassword.length < 15 || new TextEncoder().encode(newPassword).length > 72) {
      setError('Use a password with at least 15 characters and no more than 72 UTF-8 bytes.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('The new passwords do not match.');
      return;
    }
    try {
      await api.patch('/api/v1/auth/password', { currentPassword, newPassword });
      establishedSession.current = false;
      setUser(null);
      setStatus('unauthenticated');
      setChangePasswordOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setNotice('Password updated. Sign in again with your new password.');
    } catch (requestError) {
      setError(requestError?.message || 'The password could not be changed. Try again.');
    }
  };

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      setError('Enter your work email first. If the account is eligible, reset instructions will be sent.');
      return;
    }
    setError('');
    try {
      const result = await api.post('/api/v1/auth/password/reset/request', { email: email.trim() });
      setError(result?.message || 'If the account is eligible, password reset instructions will be sent.');
    } catch {
      setError('If the account is eligible, password reset instructions will be sent.');
    }
  };

  const handleLogout = async () => {
    setError('');
    try {
      await api.post('/api/v1/auth/logout');
      establishedSession.current = false;
      setUser(null);
      setEmail('');
      setPassword('');
      setStatus('unauthenticated');
    } catch {
      setError('We could not confirm sign out because the server is unavailable. Please try again.');
    }
  };

  if (status === 'authenticated' && user) {
    return (
      <>
        {user.role === 'QC'
          ? <section className="login-card" role="status"><h1 className="login-title">QC workspace</h1><p>The QC workflow is not part of this milestone yet. Your account is signed in, and project or employee data is not exposed here.</p><button className="login-button" type="button" onClick={handleLogout}>Sign out</button><button className="forgot-link" type="button" onClick={() => setChangePasswordOpen(true)}>Change password</button></section>
          : user.role === 'Project Manager' || (user.role === 'Admin' && workspace === 'projects')
          ? <ProjectManagementModule user={user} onSignOut={handleLogout} onChangePassword={() => { setError(''); setChangePasswordOpen(true); }} onSwitchPeople={user.role === 'Admin' ? () => setWorkspace('people') : undefined} />
          : <EmployeeHRModule user={user} onSignOut={handleLogout} onChangePassword={() => { setError(''); setChangePasswordOpen(true); }} onSwitchProjects={user.role === 'Admin' ? () => setWorkspace('projects') : undefined} />}
        {changePasswordOpen && <div className="ems-password-overlay" role="presentation"><section className="login-card" aria-labelledby="change-password-heading"><h2 id="change-password-heading" className="login-title">Change password</h2>{error && <div className="login-error" role="alert">{error}</div>}<form onSubmit={handleChangePassword}>
          <div className="form-group"><label htmlFor="current-password">Current password</label><div className="input-wrapper"><input id="current-password" type="password" autoComplete="current-password" required maxLength={72} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></div></div>
          <div className="form-group"><label htmlFor="new-password">New password</label><div className="input-wrapper"><input id="new-password" type="password" autoComplete="new-password" required minLength={15} maxLength={72} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></div></div>
          <div className="form-group"><label htmlFor="confirm-new-password">Confirm new password</label><div className="input-wrapper"><input id="confirm-new-password" type="password" autoComplete="new-password" required minLength={15} maxLength={72} value={confirmNewPassword} onChange={(event) => setConfirmNewPassword(event.target.value)} /></div></div>
          <button className="login-button" type="submit">Update password</button><button className="forgot-link" type="button" onClick={() => { setChangePasswordOpen(false); setError(''); }}>Cancel</button>
        </form></section></div>}
      </>
    );
  }

  if (accountAction) {
    return (
      <AccountActionPage
        kind={accountAction.kind}
        token={accountAction.token}
        onSubmit={handleAccountAction}
        onBack={returnToSignIn}
      />
    );
  }

  return (
    <LoginPage
      email={email}
      password={password}
      setEmail={setEmail}
      setPassword={setPassword}
      showPassword={showPassword}
      setShowPassword={setShowPassword}
      checkingSession={status === 'checking'}
      loading={status === 'checking' || status === 'submitting'}
      authEnabled
      error={error}
      notice={notice}
      onLogin={handleLogin}
      onForgotPassword={handleForgotPassword}
    />
  );
}

createRoot(document.getElementById('root')).render(<ProductionLogin />);
