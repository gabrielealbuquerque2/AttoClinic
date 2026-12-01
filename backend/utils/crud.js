import express from "express";
import db from "../database.js";

function criarCrud(
    table,
    idColumn,
    fields,
    obrigatorios = []
) { 
    const router = express.Router();

    function pegarDados(body) {
        const dados = {};

        fields.forEach((campo) => {  
            if (body[campo] !== undefined) {
                dados[campo] = body[campo];
            }
        });

        return dados;
    }

    function validarDados(dados) {
        const faltando = obrigatorios.filter(   
            (campo) =>
                dados[campo] === undefined ||
                dados[campo] === null ||
                String(dados[campo]).trim() === ""
        );

        return faltando;
    }

    router.get("/buscar", async (req, res) => {
        try {
            const [registros] = await db.execute(
                `SELECT * FROM ${table}`
            );

            res.json(registros);  
        } catch (error) {
            console.error(error);
            res.status(500).json({ error: "Erro ao buscar registros" });
        }
    });

    router.post("/post", async (req, res) => {
        try {
            const dados = pegarDados(req.body);  

            const faltando = validarDados(dados);  

            if (faltando.length > 0) {
                return res.status(400).json({
                    error: "Preencha os campos obrigatórios",
                    campos: faltando
                });
            }

            const colunas = Object.keys(dados); 
            const valores = Object.values(dados); 

            if (colunas.length === 0) {  
                return res.status(400).json({ error: "Nenhum dado enviado" });
            }

            const sql = ` 
                INSERT INTO ${table} (${colunas.join(", ")})  
                VALUES (${colunas.map(() => "?").join(", ")})
            `; 

            await db.execute(sql, valores);
            res.status(201).json({ message: "Cadastro realizado com sucesso" });
            
        } catch (error) {
            console.error(error);
            res.status(500).json({ error: "Erro ao cadastrar registro" });
        }
    });

    router.put("/put/:id", async (req, res) => {  
        try {
            const dados = pegarDados(req.body);  
            const colunas = Object.keys(dados);
            const valores = Object.values(dados);

            if (colunas.length === 0) {
                return res.status(400).json({ error: "Nenhum dado enviado" });
            }

            const set = colunas.map((coluna) => `${coluna} = ?`).join(", ");

            const sql = `
                UPDATE ${table}
                SET ${set}
                WHERE ${idColumn} = ?
            `;

            await db.execute(sql, [...valores, req.params.id]); 
            res.json({ message: "Registro atualizado com sucesso" });

        } catch (error) {
            console.error(error);
            res.status(500).json({ error: "Erro ao atualizar registro" });
        }
    });

    router.delete("/delete/:id", async (req, res) => {
        try {
            await db.execute(
                `DELETE FROM ${table} WHERE ${idColumn} = ?`,
                [req.params.id]  
            );

            res.json({ message: "Registro excluído com sucesso" });
        } catch (error) {
            console.error(error);

            if (error.code === "ER_ROW_IS_REFERENCED_2" || error.code === "ER_ROW_IS_REFERENCED") {
                return res.status(409).json({
                    error: "Não é possível excluir: este registro já está sendo usado em outros cadastros"
                });
            }

            res.status(500).json({ error: "Erro ao excluir registro" });
        }
    });

    return router;  
}

export default criarCrud;