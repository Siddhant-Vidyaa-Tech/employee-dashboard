const mongoose = require("mongoose");

const projectSchema = new mongoose.Schema(
{
    projectCode: {
        type: String,
        required: true,
        unique: true
    },

    projectName: {
        type: String,
        required: true
    },

    clientName: {
        type: String,
        required: true
    },

    projectManager: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Employee"
    },

    targetType: {
        type: String,
        enum: [
            "Pages",
            "Questions",
            "Minutes",
            "Hours",
            "Words",
            "Images"
        ],
        default: "Pages"
    },

    defaultDailyTarget: {
        type: Number,
        default: 0
    },

    qcRequired: {
        type: Boolean,
        default: true
    },

    status: {
        type: String,
        enum: [
            "Active",
            "Completed",
            "On Hold"
        ],
        default: "Active"
    },

    startDate: Date,

    endDate: Date,

    description: String

},
{
    timestamps: true
});

module.exports = mongoose.model("Project", projectSchema);