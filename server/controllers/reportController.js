const { ReportService } = require("../services/reportService");
const service = new ReportService();

const wrap = (fn) => async (req, res, next) => {
  try {
    const data = await fn(req);
    return res.json({ success: true, data });
  } catch (e) {
    return next(e);
  }
};

exports.qc = wrap((req) => service.qcReport(req.auth, req.query));

exports.projects = wrap((req) => service.projectReport(req.auth, req.query));

exports.attendance = wrap((req) => service.attendanceReport(req.auth, req.query));

exports.leave = wrap((req) => service.leaveReport(req.auth, req.query));

exports.payroll = wrap((req) => service.payrollReport(req.auth, req.query));

exports.payrollExport = async (req, res, next) => {
  try {
    const { csv, filename } = await service.payrollExportCsv(req.auth, req.query);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.send(csv);
  } catch (e) {
    return next(e);
  }
};

module.exports = {
  qc: exports.qc,
  projects: exports.projects,
  attendance: exports.attendance,
  leave: exports.leave,
  payroll: exports.payroll,
  payrollExport: exports.payrollExport,
};
