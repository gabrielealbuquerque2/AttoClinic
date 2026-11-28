import db from "../database.js";
import criarCrud from "../utils/crud.js";

const router = criarCrud(
    "material",
    "id_material",
    [
        "nome",
        "categoria",
        "unidade_medida",
        "qtd_disponivel",
        "qtd_minima",
        "data_validade",
        "fornecedor",
        "observacoes"
    ],
    [
        "nome",
        "categoria",
        "unidade_medida",
        "qtd_disponivel",
        "qtd_minima"
    ]
);

// filtro status
router.get("/lista", async (req, res) => {  // rota de busca dos materiais cadastrados
    try {
        const { status } = req.query;  // parametro (filtro) enviado pela URL

        let sql = `SELECT * FROM (
                SELECT
                    id_material,
                    nome,
                    categoria,
                    unidade_medida,
                    qtd_disponivel,
                    qtd_minima,
                    data_validade,
                    fornecedor,
                    observacoes,

                    CASE
                        WHEN qtd_disponivel = 0
                            THEN 'Esgotado'

                        WHEN data_validade < CURDATE()
                            THEN 'Vencido'

                        WHEN data_validade BETWEEN CURDATE()
                            AND DATE_ADD(CURDATE(), INTERVAL 30 DAY)
                            THEN 'Próximo da Validade'

                        WHEN qtd_disponivel <= qtd_minima
                            THEN 'Estoque Baixo'

                        ELSE 'Normal'
                    END AS status

                FROM material
            ) AS materiais

            WHERE 1 = 1 `;

        const valores = []; // vai guardar os valores que serao enviados aos parametros sql

        if (status && status !== "Todos os status") {  // verifica se selecionou filtro
            sql += " AND status = ?";  // add o comando sql
            valores.push(status); // add no array
        }

        sql += " ORDER BY nome";

        const [rows] = await db.execute(sql, valores); // rows recebe os materiais encontrados
        res.json(rows); // envia ao front em formato json

    } catch (error) {
        console.error(error);

        res.status(500).json({
            error: "Erro ao buscar materiais do estoque"
        });
    }
});

// resumo do estoque
router.get("/resumo", async (req, res) => {
    try {
        const [rows] = await db.execute(
            `SELECT COUNT(*) AS total_materiais,

                SUM(
                    CASE
                        WHEN qtd_disponivel > 0
                        AND qtd_disponivel <= qtd_minima
                        THEN 1
                        ELSE 0
                    END
                ) AS estoque_baixo,

                SUM(
                    CASE
                        WHEN data_validade BETWEEN CURDATE()
                        AND DATE_ADD(CURDATE(), INTERVAL 30 DAY)
                        THEN 1
                        ELSE 0
                    END
                ) AS proxima_validade,

                SUM(
                    CASE
                        WHEN qtd_disponivel = 0
                        THEN 1
                        ELSE 0
                    END
                ) AS esgotados

            FROM material`);

        res.json({   // envia os resultados pro front
            total_materiais: Number(rows[0].total_materiais),  // number garante que vai enviar num
            estoque_baixo: Number(rows[0].estoque_baixo),
            proxima_validade: Number(rows[0].proxima_validade),
            esgotados: Number(rows[0].esgotados)
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            error: "Erro ao buscar resumo do estoque"
        });
    }
});

export default router;