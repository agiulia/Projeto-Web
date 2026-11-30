const { getAllLoans, acceptLoan, rejectLoan, returnLoan } = require('../models/loanModels');
const { createBook, deleteBook, getAllBooks, updateBook, searchBookbyId } = require('../models/bookModels');
const { getAllUsers, getAllAdmins, updateRole, deleteUser } = require('../models/userModels');

const STATUS_LABEL = {
    pendente: 'Pendente',
    aceito: 'Aprovado',
    recusado: 'Recusado',
    devolvido: 'Devolvido',
};

function formatDate(value) {
    if (!value) return '-';
    return new Date(value.replace(' ', 'T') + 'Z').toLocaleDateString('pt-BR');
}

async function renderAdmin(req, res, erro = null, status = 200) {
    const loans = await getAllLoans();

    const emprestimos = loans.map((loan) => ({
        id: loan.id,
        usuario: loan.user_name,
        titulo: loan.book_title,
        data: formatDate(loan.data_solicitacao),
        status: loan.status,
        statusLabel: STATUS_LABEL[loan.status] || loan.status,
    }));

    res.status(status).render('admin/painel', {
        usuario: req.session.usuario,
        emprestimos,
        erro,
    });
}

// GET /admin
async function showAdmin(req, res) {
    try {
        await renderAdmin(req, res);
    } catch (err) {
        console.error(err);
        res.status(500).send('Erro ao carregar o painel.');
    }
}

// POST /admin/emprestimos/:id/aceitar
async function accept(req, res) {
    try {
        await acceptLoan(Number(req.params.id));
        res.redirect('/admin');
    } catch (err) {
        console.error(err);
        await renderAdmin(req, res, err.message, 400);
    }
}

// POST /admin/emprestimos/:id/recusar
async function reject(req, res) {
    try {
        await rejectLoan(Number(req.params.id));
        res.redirect('/admin');
    } catch (err) {
        console.error(err);
        await renderAdmin(req, res, err.message, 400);
    }
}

// POST /admin/emprestimos/:id/devolver
async function giveBack(req, res) {
    try {
        await returnLoan(Number(req.params.id));
        res.redirect('/admin');
    } catch (err) {
        console.error(err);
        await renderAdmin(req, res, err.message, 400);
    }
}

// Busca o estoque e monta a página de livros
async function renderBooks(req, res, { erro = null, sucesso = null, status = 200 } = {}) {
    const livros = await getAllBooks();

    res.status(status).render('admin/livros', {
        usuario: req.session.usuario,
        livros,
        erro,
        sucesso,
    });
}

// GET /admin/livros
async function showBookForm(req, res) {
    try {
        await renderBooks(req, res);
    } catch (err) {
        console.error(err);
        res.status(500).send('Erro ao carregar os livros.');
    }
}

// POST /admin/livros
async function addBook(req, res) {
    const { isbn, titulo, autores, editora, thumbnail, descricao, qtd_total } = req.body;

    try {
        const total = Number(qtd_total);
        const listaAutores = autores
            ? autores.split(',').map((a) => a.trim()).filter(Boolean)
            : [];

        const result = await createBook(
            isbn ? isbn.trim() : null,
            titulo,
            listaAutores,
            thumbnail || null,
            descricao || null,
            editora || null,
            total
        );

        await renderBooks(req, res, { sucesso: result.message });
    } catch (err) {
        console.error(err);
        await renderBooks(req, res, { erro: err.message, status: 400 });
    }
}

// POST /admin/livros/excluir  (remove o livro inteiro do acervo)
async function removeBookAdmin(req, res) {
    try {
        const id = Number(req.body.id);

        if (!Number.isInteger(id)) {
            throw new Error('Livro inválido.');
        }

        const result = await deleteBook(id);
        await renderBooks(req, res, { sucesso: result.message });
    } catch (err) {
        console.error(err);
        await renderBooks(req, res, { erro: err.message, status: 400 });
    }
}

// POST /admin/livros/:id/remover-exemplar  (tira 1 exemplar do estoque)
async function removeCopy(req, res) {
    try {

        const id = Number(req.params.id);
        const quantidade_excluir = Number(req.body.q);
        const book = await searchBookbyId(id);

        if (!Number.isInteger(quantidade_excluir) || quantidade_excluir <= 0) {
            throw new Error('A quantidade deve ser um número inteiro maior que zero.');
        }

        if (!book) {
            throw new Error('Livro não encontrado.');
        }

        if (book.qtd_disponivel <= 0) {
            throw new Error('Não há exemplares disponíveis para remover (todos estão emprestados).');
        }
        if (book.qtd_disponivel < quantidade_excluir) {
            throw new Error('Não há exemplares disponíveis para remover.');
        }
        // tira 1 do total e 1 dos disponíveis, assim os empréstimos ativos continuam batendo
        await updateBook(id, undefined, undefined, undefined, book.qtd_total - quantidade_excluir, book.qtd_disponivel - quantidade_excluir);

        await renderBooks(req, res, {
            sucesso: `${quantidade_excluir} exemplar(es) de "${book.titulo}" removido(s) do estoque.`
        });
    } catch (err) {
        console.error(err);
        await renderBooks(req, res, { erro: err.message, status: 400 });
    }
}

// POST /admin/livros/:id/adicionar-exemplar  (soma exemplares ao estoque)
async function addCopy(req, res) {
    try {
        const id = Number(req.params.id);
        const quantidade_adicionar = Number(req.body.q);
        const book = await searchBookbyId(id);

        if (!Number.isInteger(quantidade_adicionar) || quantidade_adicionar <= 0) {
            throw new Error('A quantidade deve ser um número inteiro maior que zero.');
        }

        if (!book) {
            throw new Error('Livro não encontrado.');
        }

        // soma no total e nos disponíveis, assim os empréstimos ativos continuam batendo
        await updateBook(id, undefined, undefined, undefined, book.qtd_total + quantidade_adicionar, book.qtd_disponivel + quantidade_adicionar);

        await renderBooks(req, res, {
            sucesso: `${quantidade_adicionar} exemplar(es) de "${book.titulo}" adicionado(s) ao estoque.`
        });
    } catch (err) {
        console.error(err);
        await renderBooks(req, res, { erro: err.message, status: 400 });
    }
}



async function renderUsers(req, res, erro = null, status = 200) {
    const [comuns, admins] = await Promise.all([getAllUsers(), getAllAdmins()]); // o promise.all faz com que as duas ocorram ao mesmo tempo mas espere ambas terminarem para continuar
    const usuarios = [...admins, ...comuns];

    res.status(status).render('admin/usuarios', {
        usuario: req.session.usuario,
        usuarios,
        erro,
    });
}

// GET /admin/usuarios
async function showUsers(req, res) {
    try {
        await renderUsers(req, res);
    } catch (err) {
        console.error(err);
        res.status(500).send('Erro ao carregar os usuários.');
    }
}

// POST /admin/usuarios/:id/role
async function changeUserRole(req, res) {
    const id = Number(req.params.id);

    try {
        if (id === req.session.usuario.id) {
            throw new Error('Você não pode mudar o seu próprio tipo de conta.');
        }

        await updateRole(id, req.body.role);
        res.redirect('/admin/usuarios');
    } catch (err) {
        console.error(err);
        await renderUsers(req, res, err.message, 400);
    }
}

// POST /admin/usuarios/:id/excluir
async function removeUserAdmin(req, res) {
    const id = Number(req.params.id);

    try {
        if (id === req.session.usuario.id) {
            throw new Error('Você não pode excluir a própria conta.');
        }

        await deleteUser(id);
        res.redirect('/admin/usuarios');
    } catch (err) {
        console.error(err);
        await renderUsers(req, res, err.message, 400);
    }
}

module.exports = {
    showAdmin,
    accept,
    reject,
    giveBack,
    showBookForm,
    addBook,
    removeBookAdmin,
    removeCopy,
    addCopy,
    showUsers,
    changeUserRole,
    removeUserAdmin
};