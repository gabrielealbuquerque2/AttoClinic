import express from "express";
import db from "../database.js";

const router = express.Router();

// Registrar entrada ou saída de material
router.post("/registrar", async (req, res) => {
    let conexao; // armazena uma conexao especifica com o banco de dados

    try {
        const {
            id_material,
            tipo_movimentacao,
            quantidade,
            data_movimentacao,
            motivo,
            observacao
        } = req.body;  // recebe os dados do front

        // Verifica os campos obrigatórios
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

        // Verifica o tipo de movimentação
        const tiposPermitidos = ["Entrada", "Saída"];

        if (!tiposPermitidos.includes(tipo_movimentacao)) {
            return res.status(400).json({
                error: "Tipo de movimentação inválido"
            });
        }

        // Verifica a quantidade
        if (!Number.isInteger(Number(quantidade)) || Number(quantidade) <= 0) {
            return res.status(400).json({
                error: "A quantidade deve ser um número inteiro positivo"
            });
        }

        conexao = await db.getConnection(); // solicita a conexao com banco de dados

        // Inicia a transação, que sao varias operaçoes confirmadas juntas (atualizar qtd, registrar mov)
        await conexao.beginTransaction();

        // Busca o material
        const [materiais] = await conexao.execute(
            `SELECT qtd_disponivel
             FROM material
             WHERE id_material = ?
             FOR UPDATE`,  // bloqueia o registro durante a operação, pra 2 pessoas nao alterarem juntas
            [id_material]
        );

        if (materiais.length === 0) {
            await conexao.rollback();  // desfaz a transacao se for 0

            return res.status(404).json({
                error: "Material não encontrado"
            });
        }

        const quantidadeAtual = Number(materiais[0].qtd_disponivel);
        const quantidadeMovimentada = Number(quantidade);

        let novaQuantidade;  // vai armazenar o resultado da operacao

        // Calcula a nova quantidade disponível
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

        // Atualiza a quantidade do material
        await conexao.execute(
            `UPDATE material
             SET qtd_disponivel = ?
             WHERE id_material = ?`,
            [novaQuantidade, id_material]
        );

        // Registra a movimentação no histórico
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

        // Confirma as operações (qtd de material, historico mov)
        await conexao.commit();

        res.status(201).json({
            message: "Movimentação registrada com sucesso",
            quantidade_anterior: quantidadeAtual,
            quantidade_atual: novaQuantidade
        });

    } catch (error) {
        if (conexao) {  // se tiver conexao
            await conexao.rollback(); // desfaz as operacoes, pq deu erro
        }

        console.error(error);

        res.status(500).json({
            error: "Erro ao registrar movimentação"
        });

    } finally {
        if (conexao) {
            conexao.release();  // libera a conexao com o banco
        }
    }
});

// Buscar histórico de movimentações
router.get("/historico", async (req, res) => {  // res permite enviar uma resposta ao front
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

        const [rows] = await db.execute(sql);  // envia a consulta sql ao banco e armazena o resultado em rows

        res.json(rows); // envia ao front

    } catch (error) {
        console.error(error);

        res.status(500).json({
            error: "Erro ao buscar histórico de movimentações"
        });
    }
});

export default router;