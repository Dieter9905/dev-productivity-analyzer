const mongoose = require("mongoose");

const DeveloperSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  username: String,
  commits: Number,
  tasks: Number,
  bugs: Number,
  productivityScore: Number,
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model("Developer", DeveloperSchema);