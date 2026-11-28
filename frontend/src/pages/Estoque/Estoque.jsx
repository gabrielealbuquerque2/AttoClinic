import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Row, Table } from 'react-bootstrap';
import Movimentacao from './Movimentacao';
import NovoMaterial from './NovoMaterial';
import AppLayout from '../../components/AppLayout';
import Campo from '../../components/Campo';
import PageHeader from '../../components/PageHeader';
import IndicatorCard from '../../components/IndicatorCard';
import StatusBadge from '../../components/StatusBadge';
import api, { mensagemDeErro } from '../../services/api';

// state - criar e guardar inf que podem mudar na tela
// useEffect - executar algo quando a tela é carregada ou quando determinada informação muda
// useCallback - guarda uma função para evitar que ela seja recriada desnecessariamente


function adaptarMaterial(material) { // renomeia os dados do banco
  return {
    ...material, // copia todos os dados originais vindos do banco, pq alguns nao precisa renomear
    id: material.id_material,
    quantidade: Number(material.qtd_disponivel),
    unidade: material.unidade_medida,
    quantidadeMinima: Number(material.qtd_minima),
    validade: material.data_validade
  };
}

function adaptarMovimentacao(item) { // renomeia os dados do banco
  return {
    ...item,  // copia todos os dados originais vindos do banco
    id: item.id_movimentacao,
    material: item.nome_material,
    tipo: item.tipo_movimentacao.toLowerCase() === 'entrada' ? 'entrada' : 'saida',  // retorna entrada, se nao, saida
    data: item.data_movimentacao
  };
}

function diasAteValidade(validade) {
  if (!validade) return null;

  const hoje = new Date();    
  hoje.setHours(0, 0, 0, 0);   // compara apenas os dias, sem interferencia do horario

  const dataValidade = new Date(`${validade}T00:00:00`);  // objeto de data com as horas zeradas
  const dias = (dataValidade - hoje) / 86400000;  // subtrai hoje da data de validade e divide por miliseg

  return Math.ceil(dias); // arredonda o resultado pra cima
}

function obterStatus(material) {
  const dias = diasAteValidade(material.validade);

  if (dias !== null && dias < 0) return 'Vencido'; // vencido = num negativo
  if (material.quantidade === 0) return 'Esgotado';
  if (material.quantidade < material.quantidadeMinima) return 'Estoque Baixo';
  if (dias !== null && dias <= 30) return 'Próximo da Validade';

  return 'Normal';
}

function formatarData(data) {
  if (!data) return '—';
  return new Date(`${data}T00:00:00`).toLocaleDateString('pt-BR');  // transforma a data pra versao br
}

export default function Estoque() {
  const [materiais, setMateriais] = useState([]);  // guarda informações que podem mudar durante a utilização da página
  const [historico, setHistorico] = useState([]);
  const [carregando, setCarregando] = useState(true);  // true = ainda ta carregando
  const [erro, setErro] = useState('');
  const [filtroStatus, setFiltroStatus] = useState('Todos os status');
  const [modal, setModal] = useState(null);  // material ou movimentacao
  const [materialEditando, setMaterialEditando] = useState(null);
  const [materialMovimentadoId, setMaterialMovimentadoId] = useState('');
  const [mensagem, setMensagem] = useState('');

  const carregar = useCallback(async () => {   // callback evita que a função seja recriada a cada renderização
    try {
      const [listaMateriais, listaHistorico] = await Promise.all([   // executa as duas req ao mesmo tempo e espera terminar
        api.get('/materiais/lista'),
        api.get('/estoque/movimentacoes/historico'),
      ]);
      setMateriais(listaMateriais.data.map(adaptarMaterial));     // percorre cada material e guarda a lista adaptada
      setHistorico(listaHistorico.data.map(adaptarMovimentacao));  
      setErro('');
    } catch (e) {
      setErro(mensagemDeErro(e, 'Erro ao carregar o estoque.'));
    } finally {
      setCarregando(false);
    }
  }, []);  // lista vazia = react memoriza a função e nao precisa recriar a cada renderização

  useEffect(() => {  // chama a funcao carregar assim que a tela abre
    carregar();
  }, [carregar]);  // informa que o efeito depende dessa funcao

  const materiaisComStatus = materiais.map((material) => ({  // percorre a lista e add o status pra cada material
    ...material,
    status: obterStatus(material),
  }));
  
  const materiaisFiltrados =     // mostra os materiais de acordo com os status
    filtroStatus === 'Todos os status'
      ? materiaisComStatus
      : materiaisComStatus.filter((material) => material.status === filtroStatus);

  const indicadores = [
    {
      titulo: 'Total de Materiais',
      valor: materiais.length,
      auxiliar: 'itens cadastrados',
      icone: '▦',
      tom: 'primary',
    },
    {
      titulo: 'Estoque Baixo',
      valor: materiaisComStatus.filter((material) => material.status === 'Estoque Baixo').length,
      auxiliar: 'abaixo do mínimo',
      icone: '!',
      tom: 'warning',
    },
    {
      titulo: 'Próx. da Validade',
      valor: materiais.filter((material) => {
        const dias = diasAteValidade(material.validade);
        return dias !== null && dias >= 0 && dias <= 30;   // val informada, igual ou depois de hoje, dentro dos prox 30 dias
      }).length,
      auxiliar: `vencem em até 30 dias`,
      icone: '◷',
      tom: 'info',
    },
    {
      titulo: 'Esgotados',
      valor: materiais.filter((material) => Number(material.quantidade) === 0).length,
      auxiliar: 'sem unidades disponíveis',
      icone: '×',
      tom: 'danger',
    },
  ];

  function abrirNovoMaterial() {
    setMensagem('');  // limpa msg
    setMaterialEditando(null);  // garante nenhum material selecionado pra edicao
    setModal('material'); // abre o form de novo material
  }

  async function salvarMaterial(dados) {   // cadastrar ou atualizar
    if (materialEditando) { // verifica se ta editando, se tiver entra no if
      await api.put(`/materiais/put/${materialEditando.id_material}`, dados);
      setMensagem('Material atualizado com sucesso.');
    } else {  // se tiver null entra no else 
      await api.post('/materiais/post', dados);
      setMensagem('Material cadastrado com sucesso.');
    }
    setModal(null);  // fecha o form
    setMaterialEditando(null);  // limpa o material editado
    await carregar();  // busca dnv os materiais e o historico pra atualizar a tela
  }

  async function excluirMaterial(materialId) {
    await api.delete(`/materiais/delete/${materialId}`);
    setMensagem('Material excluído com sucesso.');
    setModal(null);
    setMaterialEditando(null);
    await carregar();
  }
// --------------------------------------------------------------
  async function registrarMovimentacao(movimentacao) {
    await api.post('/estoque/movimentacoes/registrar', {
      id_material: movimentacao.materialId,
      tipo_movimentacao: movimentacao.tipo === 'entrada' ? 'Entrada' : 'Saída',
      quantidade: movimentacao.quantidade,
      data_movimentacao: movimentacao.data,
      motivo: movimentacao.motivo,
      observacao: movimentacao.observacao,
    });
    setMensagem('Movimentação registrada com sucesso.');
    setModal(null);  // fecha o form de movimentacao
    setMaterialMovimentadoId('');  // limpa o material selecionado
    await carregar();  // busca os materiais e o historico dnv, pq pode ter mudado
  }

  function abrirMovimentacao(materialId = '') {  // recebe i id do material que vai ser movimentado
    setMensagem(''); 
    setMaterialMovimentadoId(String(materialId));  // guarda o id do material selecionado
    setModal('movimentacao');  // abre o form de movimentacao
  }

  function fecharModal() {
    setModal(null);  // fecha o form
    setMaterialEditando(null);  // limpa o material
    setMaterialMovimentadoId(''); // limpa o id
  }

  return (
    <AppLayout>
      <PageHeader titulo="Estoque" subtitulo="Materiais odontológicos">
        <Button variant="outline-secondary" onClick={() => abrirMovimentacao()}>
          <span aria-hidden="true">↕</span> Movimentação
        </Button>
        <Button onClick={abrirNovoMaterial}>
          <span aria-hidden="true">+</span> Novo Material
        </Button>
      </PageHeader>

      {erro && <Alert variant="danger">{erro}</Alert>}

      {mensagem && (    // && = o alerta so aparece se a variavel tiver algum conteudo
        <Alert
          variant="success"
          role="status"   // informa a funcao do elemento
          className="py-2"
          dismissible   // pode ser fechado pelo usuario
          onClose={() => setMensagem('')}
        >
          {mensagem}
        </Alert>
      )}

      <Row className="g-3 mb-4" aria-label="Indicadores do estoque">
        {indicadores.map((indicador) => (
          <Col key={indicador.titulo} xs={12} sm={6} xl={3}>
            <IndicatorCard
              icone={indicador.icone}
              tom={indicador.tom}
              titulo={indicador.titulo}
              valor={indicador.valor}
              detalhe={indicador.auxiliar}
            />
          </Col>
        ))}
      </Row>

      <Card>
        <Card.Header className="bg-white d-flex flex-wrap align-items-center justify-content-between gap-3 py-3">
          <div>
            <h2 className="fs-5 fw-bold mb-0">Materiais em Estoque</h2>
            <small className="text-secondary">{materiaisFiltrados.length} materiais exibidos</small>
          </div>
          <Campo
            id="estoque-filtro"
            label="Filtrar por status"
            labelClassName="small text-secondary mb-0 text-nowrap"
            className="d-flex align-items-center gap-2 mb-0"
            tipo="select"
            size="sm"
            value={filtroStatus}  // mostra a opcao que ta em filtro status
            onChange={(evento) => setFiltroStatus(evento.target.value)}
          >
            <option>Todos os status</option>
            <option>Normal</option>
            <option>Estoque Baixo</option>
            <option>Próximo da Validade</option>
            <option>Esgotado</option>
            <option>Vencido</option>
          </Campo>
        </Card.Header>

        <Table responsive hover className="align-middle mb-0">
          <thead>
            <tr>
              <th>Material</th>
              <th>Categoria</th>
              <th>QTD</th>
              <th>UN</th>
              <th>MÍN</th>
              <th>Validade</th>
              <th>Fornecedor</th>
              <th>Status</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {carregando && (
              <tr>
                <td colSpan="9" className="text-center text-secondary py-4">
                  Carregando estoque...
                </td>
              </tr>
            )}
            {materiaisFiltrados.map((material) => (
              <tr key={material.id}>   {/* usado quando tem map, pra identificar cada elemento da lista */}
                <td className="fw-semibold">{material.nome}</td>
                <td>{material.categoria}</td>
                <td
                  className={`fw-bold ${
                    material.quantidade === 0
                      ? 'text-danger'
                      : material.quantidade < material.quantidadeMinima
                        ? 'text-warning-emphasis'
                        : ''
                  }`}
                >
                  {material.quantidade}
                </td>
                <td>{material.unidade}</td>
                <td>{material.quantidadeMinima}</td>
                <td>{formatarData(material.validade)}</td>
                <td>{material.fornecedor || '—'}</td>
                <td><StatusBadge status={material.status} /></td>
                <td>
                  <div className="d-flex gap-2">
                    <Button
                      variant="outline-secondary"
                      size="sm"
                      aria-label={`Editar ${material.nome}`}
                      title="Editar material"
                      onClick={() => {
                        setMaterialEditando(material);
                        setMensagem('');
                        setModal('material');
                      }}
                    >
                      ✎
                    </Button>
                    <Button
                      variant="outline-primary"
                      size="sm"
                      aria-label={`Movimentar estoque de ${material.nome}`}
                      title="Movimentar estoque"
                      onClick={() => abrirMovimentacao(material.id)}
                    >
                      ↕
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
            {!carregando && materiaisFiltrados.length === 0 && (
              <tr>
                <td colSpan="9" className="text-center text-secondary py-4">
                  Nenhum material encontrado para este status.
                </td>
              </tr>
            )}
          </tbody>
        </Table>
      </Card>

      {modal === 'material' && (
        <NovoMaterial
          material={materialEditando}
          onClose={fecharModal}
          onSave={salvarMaterial}
          onDelete={excluirMaterial}
        />
      )}
      {modal === 'movimentacao' && (
        <Movimentacao
          materiais={materiais}
          historico={historico}
          materialInicialId={materialMovimentadoId}
          onClose={fecharModal}
          onRegister={registrarMovimentacao}
        />
      )}
    </AppLayout>
  );
}
