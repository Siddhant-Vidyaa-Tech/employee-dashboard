const { LeaveService } = require("../services/leaveService");
const { hasPermission } = require("../config/permissions");
const service = new LeaveService();
const wrap = (fn) => async (req, res, next) => { try { const data = await fn(req); return res.json({ success: true, data }); } catch (e) { return next(e); } };

exports.apply = wrap((req) => service.apply(req.body, req.auth));
exports.myRequests = wrap((req) => service.myRequests(req.auth, req.query));
exports.pending = wrap((req) => service.pending(req.query));
exports.review = async (req, res, next) => { try { const data = await service.review(req.params.id, req.auth.userId, req.body); return res.json({ success: true, data }); } catch (e) { return next(e); } };
