const { ProjectService } = require("../services/projectService");
const service = new ProjectService();

function forward(next, error) { return next(error); }
async function projectList(req, res, next) { try { return res.json({ success: true, data: await service.listProjects(req.query, req.auth) }); } catch (error) { return forward(next, error); } }
async function projectCreate(req, res, next) { try { return res.status(201).json({ success: true, data: await service.createProject(req.body, req.auth) }); } catch (error) { return forward(next, error); } }
async function projectRead(req, res, next) { try { return res.json({ success: true, data: await service.getProject(req.params.projectId, req.auth) }); } catch (error) { return forward(next, error); } }
async function projectUpdate(req, res, next) { try { return res.json({ success: true, data: await service.updateProject(req.params.projectId, req.body, req.auth) }); } catch (error) { return forward(next, error); } }
async function projectStatus(req, res, next) { try { return res.json({ success: true, data: await service.setProjectStatus(req.params.projectId, req.body?.status, req.auth) }); } catch (error) { return forward(next, error); } }
async function dashboardSummary(req, res, next) { try { return res.json({ success: true, data: await service.summary(req.auth) }); } catch (error) { return forward(next, error); } }
async function projectSummary(req, res, next) { try { return res.json({ success: true, data: await service.projectSummary(req.params.projectId, req.auth) }); } catch (error) { return forward(next, error); } }
async function projectHistory(req, res, next) { try { return res.json({ success: true, data: await service.projectHistory(req.params.projectId, req.query, req.auth) }); } catch (error) { return forward(next, error); } }
async function subProjectList(req, res, next) { try { return res.json({ success: true, data: await service.listSubProjects(req.params.projectId, req.query, req.auth) }); } catch (error) { return forward(next, error); } }
async function subProjectCreate(req, res, next) { try { return res.status(201).json({ success: true, data: await service.createSubProject(req.params.projectId, req.body, req.auth) }); } catch (error) { return forward(next, error); } }
async function subProjectRead(req, res, next) { try { return res.json({ success: true, data: await service.getSubProject(req.params.subProjectId, req.auth) }); } catch (error) { return forward(next, error); } }
async function subProjectUpdate(req, res, next) { try { return res.json({ success: true, data: await service.updateSubProject(req.params.subProjectId, req.body, req.auth) }); } catch (error) { return forward(next, error); } }
async function subProjectStatus(req, res, next) { try { return res.json({ success: true, data: await service.setSubProjectStatus(req.params.subProjectId, req.body?.status, req.auth) }); } catch (error) { return forward(next, error); } }
async function assignmentList(req, res, next) { try { return res.json({ success: true, data: await service.listAssignments(req.params.projectId, req.query, req.auth) }); } catch (error) { return forward(next, error); } }
async function assignmentCreate(req, res, next) { try { return res.status(201).json({ success: true, data: await service.createAssignment(req.params.projectId, req.body, req.auth) }); } catch (error) { return forward(next, error); } }
async function assignmentRead(req, res, next) { try { return res.json({ success: true, data: await service.getAssignment(req.params.assignmentId, req.auth) }); } catch (error) { return forward(next, error); } }
async function assignmentTarget(req, res, next) { try { return res.json({ success: true, data: await service.reviseAssignmentTarget(req.params.assignmentId, req.body, req.auth) }); } catch (error) { return forward(next, error); } }
async function assignmentStatus(req, res, next) { try { const { status, reason } = req.body || {}; return res.json({ success: true, data: await service.changeAssignmentStatus(req.params.assignmentId, status, reason, req.auth) }); } catch (error) { return forward(next, error); } }
async function assignmentEnd(req, res, next) { try { const result = await service.changeAssignmentStatus(req.params.assignmentId, "Completed", req.body?.reason, req.auth); return res.json({ success: true, data: result }); } catch (error) { return forward(next, error); } }
async function myAssignments(req, res, next) { try { return res.json({ success: true, data: await service.myAssignments(req.query, req.auth) }); } catch (error) { return forward(next, error); } }
async function calendars(req, res, next) { try { return res.json({ success: true, data: await service.calendars(req.auth) }); } catch (error) { return forward(next, error); } }
async function managers(req, res, next) { try { return res.json({ success: true, data: await service.managers(req.auth) }); } catch (error) { return forward(next, error); } }
async function eligibleEmployees(req, res, next) { try { return res.json({ success: true, data: await service.eligibleEmployees(req.auth) }); } catch (error) { return forward(next, error); } }

module.exports = {
  projectList, projectCreate, projectRead, projectUpdate, projectStatus, dashboardSummary, projectSummary, projectHistory,
  subProjectList, subProjectCreate, subProjectRead, subProjectUpdate, subProjectStatus,
  assignmentList, assignmentCreate, assignmentRead, assignmentTarget, assignmentStatus, assignmentEnd,
  myAssignments, calendars, managers, eligibleEmployees,
};
