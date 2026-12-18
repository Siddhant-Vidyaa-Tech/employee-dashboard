const { AttendanceService } = require("../services/attendanceService");
const service = new AttendanceService();
const wrap = (fn) => async (req, res, next) => { try { const data = await fn(req); return res.json({ success: true, data }); } catch (e) { return next(e); } };

exports.checkIn = wrap((req) => service.checkIn(req.auth));
exports.checkOut = wrap((req) => service.checkOut(req.auth));
exports.monthly = wrap((req) => service.monthly(req.query.employeeRecordId, req.auth, { month: req.query.month, page: req.query.page, limit: req.query.limit }));
exports.correct = async (req, res, next) => { try { const data = await service.correct(req.params.id, req.auth, req.body || {}); return res.json({ success: true, data }); } catch (e) { return next(e); } };
