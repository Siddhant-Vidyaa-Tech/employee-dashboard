const Employee = require("../models/Employee");

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

class EmployeeRepository {
  constructor(model = Employee) { this.model = model; }

  async list({ page, limit, search, department, designation, employmentStatus, joiningFrom, joiningTo, sortBy, sortOrder }) {
    const filter = {};
    if (search) {
      const pattern = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ employeeId: pattern }, { firstName: pattern }, { lastName: pattern }];
    }
    if (department) {filter.department = department;}
    if (designation) {filter.designation = designation;}
    if (employmentStatus) {filter.onboardingStatus = employmentStatus;}
    if (joiningFrom || joiningTo) {
      filter.joiningDate = {};
      if (joiningFrom) {filter.joiningDate.$gte = new Date(`${joiningFrom}T00:00:00.000Z`);}
      if (joiningTo) {filter.joiningDate.$lte = new Date(`${joiningTo}T23:59:59.999Z`);}
    }
    const allowedSort = new Set(["employeeId", "firstName", "lastName", "department", "designation", "joiningDate", "createdAt", "onboardingStatus"]);
    const key = allowedSort.has(sortBy) ? sortBy : "createdAt";
    const direction = sortOrder === "asc" ? 1 : -1;
    const [items, total] = await Promise.all([
      this.model.find(filter).sort({ [key]: direction, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(),
      this.model.countDocuments(filter),
    ]);
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  findById(id) { return this.model.findById(id).lean(); }
  findByIdWithDocumentKeys(id) { return this.model.findById(id).select("+documents.storageKey").lean(); }
  findByUserId(userId) { return this.model.findOne({ userId }).lean(); }
  findByWorkEmail(email, excludingId) {
    const query = { email: { $regex: `^${escapeRegex(email)}$`, $options: "i" } };
    if (excludingId) {query._id = { $ne: excludingId };}
    return this.model.findOne(query).select("_id").lean();
  }
  findActiveManager(id, excludingId) {
    const query = { _id: id, onboardingStatus: "Active" };
    if (excludingId) {query._id = { $eq: id, $ne: excludingId };}
    return this.model.findOne(query).select("_id").lean();
  }
  create(fields) { return this.model.create(fields); }
  async update(id, fields) {
    const record = await this.model.findById(id);
    if (!record) {return null;}
    for (const [key, value] of Object.entries(fields)) {record.set(key, value);}
    await record.save();
    return record.toObject();
  }
  async updateDocumentVerification(employeeId, documentId, fields) {
    return this.model.findOneAndUpdate(
      { _id: employeeId, "documents._id": documentId },
      {
        $set: {
          "documents.$.verificationStatus": fields.verificationStatus,
          "documents.$.verifiedByUserId": fields.verifiedByUserId,
          "documents.$.verifiedAt": fields.verifiedAt,
          "documents.$.rejectionReason": fields.rejectionReason,
        },
        $push: { "documents.$.reviewHistory": {
          verificationStatus: fields.verificationStatus,
          reviewedByUserId: fields.verifiedByUserId,
          reviewedAt: fields.verifiedAt,
          ...(fields.rejectionReason ? { reason: fields.rejectionReason } : {}),
        } },
      },
      { new: true, runValidators: true }
    ).lean();
  }
  async addDocument(employeeId, document) {
    return this.model.findByIdAndUpdate(employeeId, { $push: { documents: document } }, { new: true, runValidators: true }).lean();
  }
  async report() {
    const [departments, lifecycle] = await Promise.all([
      this.model.aggregate([{ $group: { _id: { $ifNull: ["$department", "Unassigned"] }, count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
      this.model.aggregate([{ $group: { _id: { $ifNull: ["$onboardingStatus", "Legacy"] }, count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    ]);
    return { departments, lifecycle };
  }
}

module.exports = { EmployeeRepository, escapeRegex };
