import express from "express";
import db from "../database.js";

const router = express.Router();

router.post("/registrar", async (req, res) => {
    let conexao; 

    try {
        const {
            id_material,
            tipo_movimentacao,
            quantidade,
            data_movimentacao,
            motivo,
            observacao
        } = req.body;  

        if (
            !id_material ||
            !tipo_movimentacao ||
            !quantidade ||
            !data_movimentacao ||
            !motivo
        ) {
            return res.status(400).json({
                error: "Preencha todos os campos obrigatórios"
            });
        }

        const tiposPermitidos = ["Entrada", "Saída"];

        if (!tiposPermitidos.includes(tipo_movimentacao)) {
            return res.status(400).json({
                error: "Tipo de movimentação inválido"
            });
        }

        if (!Number.isInteger(Number(quantidade)) || Number(quantidade) <= 0) {
            return res.status(400).json({
                error: "A quantidade deve ser um número inteiro positivo"
            });
        }

        conexao = await db.getConnection();

        await conexao.beginTransaction();

        const [materiais] = await conexao.execute(
            `SELECT qtd_disponivel
             FROM material
             WHERE id_material = ?
             FOR UPDATE`, 
            [id_material]
        );

        if (materiais.length === 0) {
            await conexao.rollback();  

            return res.status(404).json({
                error: "Material não encontrado"
            });
        }

        const quantidadeAtual = Number(materiais[0].qtd_disponivel);
        const quantidadeMovimentada = Number(quantidade);

        let novaQuantidade;  

        if (tipo_movimentacao === "Entrada") {
            novaQuantidade = quantidadeAtual + quantidadeMovimentada;
        } else {
            novaQuantidade = quantidadeAtual - quantidadeMovimentada;

            if (novaQuantidade < 0) {
                await conexao.rollback();

                return res.status(400).json({
                    error: "Não há quantidade suficiente em estoque"
                });
            }
        }

        await conexao.execute(
            `UPDATE material
             SET qtd_disponivel = ?
             WHERE id_material = ?`,
            [novaQuantidade, id_material]
        );

        await conexao.execute(
            `INSERT INTO movimentacao_estoque
            (
                id_material,
                tipo_movimentacao,
                quantidade,
                data_movimentacao,
                motivo,
                observacao
            )
            VALUES (?, ?, ?, ?, ?, ?)`,
            [
                id_material,
                tipo_movimentacao,
                quantidadeMovimentada,
                data_movimentacao,
                motivo,
                observacao || null
            ]
        );

        await conexao.commit();

        res.status(201).json({
            message: "Movimentação registrada com sucesso",
            quantidade_anterior: quantidadeAtual,
            quantidade_atual: novaQuantidade
        });

    } catch (error) {
        if (conexao) {  
            await conexao.rollback(); 
        }

        console.error(error);

        res.status(500).json({
            error: "Erro ao registrar movimentação"
        });

    } finally {
        if (conexao) {
            conexao.release(); 
        }
    }
});

router.get("/historico", async (req, res) => {  
    try {
        const sql = `
            SELECT
                movimentacao_estoque.id_movimentacao,
                movimentacao_estoque.id_material,
                material.nome AS nome_material,
                movimentacao_estoque.tipo_movimentacao,
                movimentacao_estoque.quantidade,
                movimentacao_estoque.data_movimentacao,
                movimentacao_estoque.motivo,
                movimentacao_estoque.observacao

            FROM movimentacao_estoque

            INNER JOIN material
                ON movimentacao_estoque.id_material = material.id_material

            ORDER BY movimentacao_estoque.data_movimentacao DESC,
                     movimentacao_estoque.id_movimentacao DESC
        `;

        const [rows] = await db.execute(sql);  

        res.json(rows); 

    } catch (error) {
        console.error(error);

        res.status(500).json({
            error: "Erro ao buscar histórico de movimentações"
        });
    }
});

export default router;