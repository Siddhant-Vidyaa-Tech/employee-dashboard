const express = require("express");
const controller = require("../controllers/projectController");
const { requireAuth, requirePermission } = require("../middleware/authMiddleware");

const router = express.Router();
const auth = requireAuth;
const projectManage = requirePermission("projects:manage:scoped");
const projectRead = requirePermission("projects:read:scoped");
const assignmentManage = requirePermission("assignments:manage:scoped");

router.get("/employees/me/assignments", auth, requirePermission("projects:read:self"), controller.myAssignments);
router.get("/projects/summary", auth, projectRead, controller.dashboardSummary);
router.get("/projects/managers", auth, requirePermission("projects:manage:all"), controller.managers);
router.get("/projects/eligible-employees", auth, projectManage, controller.eligibleEmployees);
router.get("/projects/working-calendars", auth, projectManage, controller.calendars);
router.get("/projects", auth, projectRead, controller.projectList);
router.post("/projects", auth, projectManage, controller.projectCreate);
router.get("/projects/:projectId/summary", auth, projectRead, controller.projectSummary);
router.get("/projects/:projectId/history", auth, projectRead, controller.projectHistory);
router.get("/projects/:projectId/subprojects", auth, projectRead, controller.subProjectList);
router.post("/projects/:projectId/subprojects", auth, projectManage, controller.subProjectCreate);
router.get("/projects/:projectId/assignments", auth, projectRead, controller.assignmentList);
router.post("/projects/:projectId/assignments", auth, assignmentManage, controller.assignmentCreate);
router.get("/projects/:projectId", auth, projectRead, controller.projectRead);
router.patch("/projects/:projectId", auth, projectManage, controller.projectUpdate);
router.patch("/projects/:projectId/status", auth, projectManage, controller.projectStatus);

router.get("/subprojects/:subProjectId", auth, projectRead, controller.subProjectRead);
router.patch("/subprojects/:subProjectId", auth, projectManage, controller.subProjectUpdate);
router.patch("/subprojects/:subProjectId/status", auth, projectManage, controller.subProjectStatus);

router.get("/assignments/:assignmentId", auth, controller.assignmentRead);
router.patch("/assignments/:assignmentId", auth, assignmentManage, controller.assignmentTarget);
router.patch("/assignments/:assignmentId/status", auth, assignmentManage, controller.assignmentStatus);
router.post("/assignments/:assignmentId/end", auth, assignmentManage, controller.assignmentEnd);

module.exports = router;
