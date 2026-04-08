const axios = require("axios");

exports.getGithubData = async (req, res) => {
  try {
    const username = req.params.username;

    const response = await axios.get(
      `https://api.github.com/users/${username}/repos`
    );

    res.json(response.data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};