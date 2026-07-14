const mongoose = require("mongoose");

const productionSchema = new mongoose.Schema(
{
    employee: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Employee",
        required: true
    },

    project: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Project",
        required: true
    },

    productionDate: {
        type: Date,
        required: true
    },

    productionQuantity: {
        type: Number,
        required: true
    },

    targetQuantity: {
        type: Number,
        required: true
    },

    lag: {
        type: Number,
        default: 0
    },

    bonus: {
        type: Number,
        default: 0
    },

    qcRequired: {
        type: Boolean,
        default: true
    },

    qcStatus: {
        type: String,
        enum: [
            "Pending",
            "Approved",
            "Partially Approved",
            "Rejected"
        ],
        default: "Pending"
    },

    approvedQuantity: {
        type: Number,
        default: 0
    },

    remarks: {
        type: String
    }

},
{
    timestamps: true
});

module.exports = mongoose.model("Production", productionSchema);