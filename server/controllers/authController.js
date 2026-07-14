const User = require("../models/User");
const bcrypt = require("bcryptjs");

// Register User
exports.register = async (req, res) => {
  try {
    const { employeeId, name, email, password, role } = req.body;

    // Check existing user
    const existingUser = await User.findOne({ employeeId });

    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: "Employee ID already exists",
      });
    }

    // Encrypt password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user
    const user = await User.create({
      employeeId,
      name,
      email,
      password: hashedPassword,
      role,
      status: "Active",
    });

    const userResponse = {
    id: user._id,
    employeeId: user.employeeId,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status
};

res.status(201).json({
    success: true,
    message: "User registered successfully",
    user: userResponse
});

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};