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
  error,
  onLogin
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
                placeholder="employee@vidyaatech.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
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
              >
                Forgot Password?
              </button>

            </div>

            <div className="input-wrapper">

              <LockKeyhole aria-hidden="true" className="input-icon" />

              <input
                type={showPassword ? "text" : "password"}
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />

              <button
                type="button"
                className="eye-button"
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
            disabled={loading}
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
              Your information is encrypted and securely stored.
            </span>

          </div>

        </div>

      </div>

    </div>

  );

}

export default LoginPage;
