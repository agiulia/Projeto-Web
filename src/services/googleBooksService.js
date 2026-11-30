const BASE_URL = 'https://www.googleapis.com/books/v1/volumes';

function buildUrl(term) {
    // ele muda alguns caracteres para o formato de busca por exemplo " " -> %20
    const query = encodeURIComponent(term);
    const apiKey = process.env.GOOGLE_BOOKS_API_KEY;
    return `${BASE_URL}?q=${query}&key=${apiKey}`;

}

async function searchBooks(term) {
    const url = buildUrl(term);
    console.log(url);
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error('Erro ao buscar livros no Google');
    }

    const data = await response.json();

    if (!data.items) {
        return [];
    }

    return data.items.map((item) => {
        const info = item.volumeInfo;

        return {
            isbn: info.industryIdentifiers?.find(
                item => item.type === 'ISBN_13'
            )?.identifier || null,
            title: info.title || 'Sem título',
            authors: info.authors || [],
            description: info.description || 'Sem descrição',
            thumbnail: info.imageLinks?.thumbnail || null,
            publisher: info.publisher || null,
            year: info.publishedDate ? info.publishedDate.slice(0, 4) : null,
            categories: info.categories || []
        };
    });
}

async function searchBooksByAuthor(author) {
    const term = `inauthor:"${author}"`;
    return searchBooks(term);
}

module.exports = {
    searchBooks, searchBooksByAuthor,
};