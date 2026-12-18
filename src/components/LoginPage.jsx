import React from "react";
import { Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import "./styles/login.css";

import logo from "../assets/logo.png";

function LoginPage({
  email,
  password,
  setEmail,
  setPassword,
  showPassword,
  setShowPassword,
  checkingSession,
  loading,
  authEnabled = true,
  error,
  notice,
  onLogin,
  onForgotPassword
}) {

  return (

    <div className="login-container">

      {/* LEFT HERO SECTION */}

      <div className="hero-section">

        <div className="hero-polygon" aria-hidden="true" />

        <div className="hero-content">

          <img
            src={logo}
            alt="Vidyaa Tech"
            className="hero-logo"
          />

          <p className="hero-tagline">
            Draft Smart, Serve Excellence
          </p>

          <h1 className="hero-title">

            <span className="white">
              Your work.
            </span>

            <span className="white">
              Your Progress.
            </span>

            <span className="blue">
              All in one place.
            </span>

          </h1>

        </div>

      </div>

      {/* RIGHT LOGIN SECTION */}

      <div className="login-section">

        <div className="login-card">

          <p className="portal-text">
            EMPLOYEE PORTAL
          </p>

          <h2 className="login-title">
            Welcome back
          </h2>

          <p className="login-subtitle">
            Sign in with your assigned work credentials.
          </p>

          {notice && (
            <div className="security-message" role="status">
              <ShieldCheck aria-hidden="true" className="security-icon" />
              <span>{notice}</span>
            </div>
          )}

          {!authEnabled && (
            <div className="login-error" role="status">
              Employee sign-in is temporarily unavailable while the secure access service is being prepared. Please check back soon.
            </div>
          )}

          {
            error && (
              <div className="login-error">
                {error}
              </div>
            )
          }

          {/* EMAIL */}

          <div className="form-group">

            <label>
              Work email
            </label>

            <div className="input-wrapper">

              <Mail aria-hidden="true" className="input-icon" />

              <input
                type="email"
                placeholder="name@example.invalid"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={!authEnabled}
              />

            </div>

          </div>

          {/* PASSWORD */}

          <div className="form-group">

            <div className="password-header">

              <label>
                Password
              </label>

              <button
                type="button"
                className="forgot-link"
                disabled={!authEnabled || !onForgotPassword || loading}
                onClick={onForgotPassword}
              >
                Forgot Password?
              </button>

            </div>

            <div className="input-wrapper">

              <LockKeyhole aria-hidden="true" className="input-icon" />

              <input
                type={showPassword ? "text" : "password"}
                placeholder="Password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={!authEnabled}
              />

              <button
                type="button"
                className="eye-button"
                disabled={!authEnabled}
                onClick={() =>
                  setShowPassword(!showPassword)
                }
              >

                {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}

              </button>

            </div>
                      </div>

          {/* LOGIN BUTTON */}

          <button
            className="login-button"
            type="button"
            onClick={onLogin}
            disabled={!authEnabled || loading}
          >
            {loading ? (
              checkingSession ? "Checking session…" : "Signing in..."
            ) : (
              <>
                <span>Sign in securely</span>
                <span className="login-arrow">↗</span>
              </>
            )}
          </button>

          {/* SECURITY MESSAGE */}

          <div className="security-message">

            <ShieldCheck aria-hidden="true" className="security-icon" />

            <span>
              {authEnabled
                ? 'Your sign-in is protected by a secure server session.'
                : 'Sign-in is unavailable. No account information is being submitted.'}
            </span>

          </div>

        </div>

      </div>

    </div>

  );

}

export default LoginPage;
