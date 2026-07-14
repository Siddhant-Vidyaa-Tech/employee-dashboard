const Production = require("../models/Production");
const Project = require("../models/Project");

exports.createProduction = async (req, res) => {
    try {

        const {
            employee,
            project,
            productionDate,
            productionQuantity,
            remarks
        } = req.body;

        // Find Project
        const projectData = await Project.findById(project);

        if (!projectData) {
            return res.status(404).json({
                success: false,
                message: "Project not found"
            });
        }

        const targetQuantity = projectData.defaultDailyTarget;

        // Lag Formula
        const lag = 1 - (productionQuantity / targetQuantity);

        const bonus = lag < 0 ? Math.abs(lag) : 0;

        const production = await Production.create({

            employee,

            project,

            productionDate,

            productionQuantity,

            targetQuantity,

            lag,

            bonus,

            qcRequired: projectData.qcRequired,

            qcStatus: "Pending",

            approvedQuantity: 0,

            remarks

        });

        res.status(201).json({
            success: true,
            message: "Production saved successfully",
            production
        });

    } catch (error) {

        res.status(500).json({
            success: false,
            message: error.message
        });

    }
};