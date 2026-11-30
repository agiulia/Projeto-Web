const { getActiveLoanIsbnsByUser } = require('../models/loanModels');

exports.index = async (req, res) => {
  let isbnsEmprestados = [];

  try {
    if (req.session.usuario) {
      isbnsEmprestados = await getActiveLoanIsbnsByUser(req.session.usuario.id);
    }
  } catch (err) {
    // o aviso é só uma conveniência: se falhar, a página abre normalmente
    console.error(err);
  }

  res.render('index', { livros: [], busca: '', erro: null, isbnsEmprestados });
};
