import express from "express";
import db from "../database.js";

function criarCrud(
    table,
    idColumn,
    fields,
    obrigatorios = []
) { // fields = lista das colunas
    const router = express.Router();

    // Seleciona apenas os campos permitidos vindos front
    function pegarDados(body) {
        const dados = {};

        fields.forEach((campo) => {  // valida de acordo com fields
            if (body[campo] !== undefined) {
                dados[campo] = body[campo];
            }
        });

        return dados;
    }

    // Valida os campos obrigatórios
    function validarDados(dados) {
        const faltando = obrigatorios.filter(   // percorre os campos obrigatorios
            (campo) =>
                dados[campo] === undefined ||
                dados[campo] === null ||
                String(dados[campo]).trim() === ""
        );

        return faltando;
    }

    // Buscar todos
    router.get("/buscar", async (req, res) => {
        try {
            const [registros] = await db.execute( // guarda o resultado sql em registros
                `SELECT * FROM ${table}`
            );

            res.json(registros);  // envia ao front em json
        } catch (error) {
            console.error(error);
            res.status(500).json({ error: "Erro ao buscar registros" });
        }
    });

    // Cadastrar
    router.post("/post", async (req, res) => {
        try {
            const dados = pegarDados(req.body);  // pega os dados do front e mantem so os permitidos

            const faltando = validarDados(dados);  // ve se os obrigatorios foram preenchidos

            if (faltando.length > 0) {
                return res.status(400).json({
                    error: "Preencha os campos obrigatórios",
                    campos: faltando
                });
            }

            const colunas = Object.keys(dados); // pega os nomes das colunas
            const valores = Object.values(dados); // pega os dados de cada coluna

            if (colunas.length === 0) {  // se nao tiver nenhuma coluna
                return res.status(400).json({ error: "Nenhum dado enviado" });
            }

            const sql = ` 
                INSERT INTO ${table} (${colunas.join(", ")})  
                VALUES (${colunas.map(() => "?").join(", ")})
            `; 
            // join transforma os nomes da coluna em string separada por virgula, .map cria um ? pra cada coluna

            await db.execute(sql, valores);
            res.status(201).json({ message: "Cadastro realizado com sucesso" });
            
        } catch (error) {
            console.error(error);
            res.status(500).json({ error: "Erro ao cadastrar registro" });
        }
    });

    // Editar
    router.put("/put/:id", async (req, res) => {  // passa o id que quer editar
        try {
            const dados = pegarDados(req.body);   // pega os compos permitidos
            const colunas = Object.keys(dados); // pega os nomes das colunas
            const valores = Object.values(dados); // pega os dados de cada coluna

            if (colunas.length === 0) {
                return res.status(400).json({ error: "Nenhum dado enviado" });
            }

            const set = colunas.map((coluna) => `${coluna} = ?`).join(", ");

            const sql = `
                UPDATE ${table}
                SET ${set}
                WHERE ${idColumn} = ?
            `;

            await db.execute(sql, [...valores, req.params.id]);  // envia o comando, a const valores, e pega o parametro da URL
            res.json({ message: "Registro atualizado com sucesso" });

        } catch (error) {
            console.error(error);
            res.status(500).json({ error: "Erro ao atualizar registro" });
        }
    });

    // Excluir
    router.delete("/delete/:id", async (req, res) => {
        try {
            await db.execute(
                `DELETE FROM ${table} WHERE ${idColumn} = ?`,
                [req.params.id]  // parametro enviado na URL
            );

            res.json({ message: "Registro excluído com sucesso" });
        } catch (error) {
            console.error(error);

            // registro usado por outra tabela (ex: material com movimentações), nao pode excluir
            if (error.code === "ER_ROW_IS_REFERENCED_2" || error.code === "ER_ROW_IS_REFERENCED") {
                return res.status(409).json({
                    error: "Não é possível excluir: este registro já está sendo usado em outros cadastros"
                });
            }

            res.status(500).json({ error: "Erro ao excluir registro" });
        }
    });

    return router;  // quando chamar criarcrud, recebe as rotas prontas
}

export default criarCrud;