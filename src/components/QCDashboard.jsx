import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../lib/apiClient";

/**
 * Minimal QC (Quality Control) dashboard.
 *
 * Consumes ONLY the existing, authorized backend API:
 *   GET /api/v1/production/history  (permission: production:review:assigned)
 *
 * Response contract: { success: true, data: { items: [...], total, page, pages } }
 * All data is assigned-only (scoped to the authenticated QC actor). The queue
 * and reports/qc endpoints are intentionally NOT used.
 *
 * No new business workflows are invented; no new runtime dependencies added.
 *
 * Props:
 *   user          - authenticated session user (must have role 'QC')
 *   onSignOut     - logout handler
 *   onChangePassword - password change handler
 */
export default function QCDashboard({ onSignOut, onChangePassword }) {
  const [history, setHistory] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, pages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.get("/api/v1/production/history?page=1&limit=50");
      const payload = result && result.data ? result.data : {};
      const items = Array.isArray(payload.items) ? payload.items : [];
      setHistory(items);
      setPagination({
        total: Number(payload.total || 0),
        page: Number(payload.page || 1),
        pages: Number(payload.pages || 0),
      });
    } catch (requestError) {
      // Display failure distinctly: an error alert, no partial/stale data.
      setHistory([]);
      setPagination({ total: 0, page: 1, pages: 0 });
      setError(requestError instanceof ApiError ? requestError.message : "QC history could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const statusLabel = (item) => item?.submissionStatus || "—";

  return (
    <section className="qc-dashboard" role="region" aria-label="QC dashboard">
      <header className="ems-topbar">
        <div>
          <small>QUALITY CONTROL</small>
          <h1>QC Dashboard</h1>
          <p>Assigned production history only — scoped to this QC actor.</p>
        </div>
        <div className="ems-sidebar-actions">
          <button onClick={onChangePassword}>Change password</button>
          <button onClick={onSignOut}>Sign out</button>
        </div>
      </header>

      {error && <div className="ems-alert error" role="alert">{error}</div>}

      {loading ? (
        <div className="ems-loading" role="status">Loading assigned QC history…</div>
      ) : (
        <>
          <section className="ems-card">
            <div className="ems-card-head">
              <div>
                <h2>Assigned Review History</h2>
                <p>Previously reviewed production records for this actor.</p>
              </div>
            </div>
            <div className="ems-table-wrap">
              <table className="ems-table">
                <thead>
                  <tr>
                    <th>Record</th><th>Submission status</th><th>Production date</th><th>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {history.length === 0 ? (
                    <tr><td colSpan="4">No assigned history available.</td></tr>
                  ) : (
                    history.map((item) => (
                      <tr key={item._id || item.id || item.recordId}>
                        <td>{item.productionRecordId || item._id || "—"}</td>
                        <td><span className="ems-status">{statusLabel(item)}</span></td>
                        <td>{item.productionDate || "—"}</td>
                        <td>{item.updatedAt || "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {pagination.total > 0 && (
              <div className="ems-pagination">
                <span>{pagination.total} record(s) — page {pagination.page} of {pagination.pages}</span>
              </div>
            )}
          </section>
        </>
      )}
    </section>
  );
}
