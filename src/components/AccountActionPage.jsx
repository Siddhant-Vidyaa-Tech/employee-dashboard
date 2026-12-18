import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import './styles/login.css';
import logo from '../assets/logo.png';

const COPY = {
  invitation: {
    title: 'Accept invitation',
    subtitle: 'Set up your employee portal sign-in.',
    button: 'Activate account',
    successTitle: 'Invitation accepted',
    successMessage: 'Your account is ready. Sign in with your invited email and new password.',
  },
  reset: {
    title: 'Reset password',
    subtitle: 'Choose a new password for your employee portal account.',
    button: 'Save new password',
    successTitle: 'Password updated',
    successMessage: 'Your password was changed. Sign in again with the new password.',
  },
};

function AccountActionPage({ kind, token, onSubmit, onBack }) {
  const copy = COPY[kind];
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState(token ? '' : 'This link is missing its one-time token. Request a new link.');

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    if (!token) {
      setError('This link is missing its one-time token. Request a new link.');
      return;
    }
    if (password.length < 15 || new TextEncoder().encode(password).length > 72) {
      setError('Use a password with at least 15 characters and no more than 72 UTF-8 bytes.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }
    if (kind === 'invitation' && !email.trim()) {
      setError('Enter the email address that received the invitation.');
      return;
    }

    setBusy(true);
    try {
      await onSubmit({ token, email: email.trim(), password });
      setComplete(true);
      setPassword('');
      setConfirmPassword('');
      setEmail('');
    } catch (requestError) {
      setError(requestError?.message || 'The request could not be completed. Request a new link and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-container">
      <div className="hero-section">
        <div className="hero-polygon" aria-hidden="true" />
        <div className="hero-content">
          <img src={logo} alt="Vidyaa Tech" className="hero-logo" />
          <p className="hero-tagline">Draft Smart, Serve Excellence</p>
          <h1 className="hero-title">
            <span className="white">Your work.</span>
            <span className="white">Your Progress.</span>
            <span className="blue">All in one place.</span>
          </h1>
        </div>
      </div>
      <main className="login-section">
        <section className="login-card" aria-live="polite">
          <p className="portal-text">EMPLOYEE PORTAL</p>
          <h2 className="login-title">{complete ? copy.successTitle : copy.title}</h2>
          <p className="login-subtitle">{complete ? copy.successMessage : copy.subtitle}</p>

          {!complete && (
            <form onSubmit={handleSubmit}>
              {kind === 'invitation' && (
                <div className="form-group">
                  <label htmlFor="invitation-email">Invited email</label>
                  <div className="input-wrapper">
                    <input
                      id="invitation-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                    />
                  </div>
                </div>
              )}
              <div className="form-group">
                <label htmlFor="account-action-password">New password</label>
                <div className="input-wrapper">
                  <input
                    id="account-action-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={15}
                    maxLength={72}
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </div>
              </div>
              <div className="form-group">
                <label htmlFor="account-action-password-confirm">Confirm new password</label>
                <div className="input-wrapper">
                  <input
                    id="account-action-password-confirm"
                    type="password"
                    autoComplete="new-password"
                    minLength={15}
                    maxLength={72}
                    required
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                  />
                </div>
              </div>
              {error && <div className="login-error" role="alert">{error}</div>}
              <button className="login-button" type="submit" disabled={busy || !token}>
                {busy ? 'Please wait…' : copy.button}
              </button>
            </form>
          )}

          {complete && (
            <div className="security-message" role="status">
              <ShieldCheck aria-hidden="true" className="security-icon" />
              <span>{copy.successMessage}</span>
            </div>
          )}
          <button className="forgot-link" type="button" onClick={() => onBack(complete)}>
            Return to sign in
          </button>
        </section>
      </main>
    </div>
  );
}

export default AccountActionPage;
