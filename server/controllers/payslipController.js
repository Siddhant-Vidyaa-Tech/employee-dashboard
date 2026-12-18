const { PayslipService } = require("../services/payslipService");
const service = new PayslipService();
const wrap = (fn) => async (req, res, next) => { try { const data = await fn(req); return res.json({ success: true, data }); } catch (e) { return next(e); } };

exports.list = wrap((req) => service.listForEmployee(req.query.employeeRecordId, req.auth, { page: req.query.page, limit: req.query.limit }));

exports.generate = async (req, res, next) => {
  try {
    const { employeeRecordId, monthStart, monthEnd } = req.body || {};
    const data = await service.generatePayslip(employeeRecordId, monthStart, monthEnd, req.auth);
    return res.status(201).json({ success: true, data });
  } catch (e) { return next(e); }
};

exports.download = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { buffer, mimeType, filename } = await service.downloadPayslip(id, req.auth);
    res.set("Content-Type", mimeType);
    res.set("Content-Disposition", `attachment; filename="${filename}"`);
    res.set("Content-Length", buffer.length);
    return res.send(buffer);
  } catch (e) { return next(e); }
};
