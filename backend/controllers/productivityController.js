const Developer = require("../models/Developer");

exports.calculateScore = (req, res) => {
  const { commits, tasks, bugs, userId } = req.body;

  const score = Math.max(0, (commits * 2) + (tasks * 3) - (bugs * 2));
  
  res.json({ score, commits, tasks, bugs });
};

exports.saveHistory = async (req, res) => {
  try {
    const { userId, username, commits, tasks, bugs, score } = req.body;
    
    const history = new Developer({
      userId,
      username,
      commits,
      tasks,
      bugs,
      productivityScore: score
    });
    
    await history.save();
    res.json({ message: "History saved", history });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getHistory = async (req, res) => {
  try {
    const { userId } = req.params;
    const history = await Developer.find({ userId }).sort({ createdAt: -1 }).limit(30);
    res.json(history);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};