const mongoose = require("mongoose");

const employeeSchema = new mongoose.Schema(
{
    employeeId: {
        type: String,
        required: true,
        unique: true
    },

    firstName: {
        type: String,
        required: true
    },

    lastName: {
        type: String,
        required: true
    },

    email: {
        type: String,
        required: true,
        unique: true
    },

    phone: String,

    password: {
        type: String,
        required: true
    },

    role: {
        type: String,
        enum: [
            "Admin",
            "HR",
            "Project Manager",
            "QC",
            "Employee"
        ],
        default: "Employee"
    },

    department: {
        type: String
    },

    designation: {
        type: String
    },

    reportingManager: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Employee"
    },

    joiningDate: {
        type: Date
    },

    salary: {
        type: Number,
        default: 0
    },

    employmentType: {
        type: String,
        enum: [
            "Permanent",
            "Contract",
            "Intern",
            "Freelancer"
        ],
        default: "Permanent"
    },

    status: {
        type: String,
        enum: [
            "Active",
            "Inactive",
            "Resigned"
        ],
        default: "Active"
    }

},
{
    timestamps: true
});

module.exports = mongoose.model("Employee", employeeSchema);