const { GrievanceService } = require("../services/grievanceService");
const service = new GrievanceService();
const wrap = (fn) => async (req, res, next) => { try { const data = await fn(req); return res.json({ success: true, data }); } catch (e) { return next(e); } };

exports.submit = wrap((req) => service.submit(req.body, req.auth));
exports.list = wrap((req) => service.list(req.query.employeeRecordId, req.auth, { page: req.query.page, limit: req.query.limit, status: req.query.status }));
exports.update = async (req, res, next) => { try { const data = await service.update(req.params.id, req.auth, req.body || {}); return res.json({ success: true, data }); } catch (e) { return next(e); } };
exports.resolve = async (req, res, next) => { try { const data = await service.resolve(req.params.id, req.auth, req.body || {}); return res.json({ success: true, data }); } catch (e) { return next(e); } };
