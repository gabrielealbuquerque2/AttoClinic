import { useState } from 'react';
import { Alert, Button, Col, Form, Modal, Row } from 'react-bootstrap';
import Campo from '../../components/Campo';
import { mensagemDeErro } from '../../services/api';

const categorias = [
  'Anestésicos',
  'Descartáveis',
  'Higiene',
  'Instrumentais',
  'Restauração',
  'Outros',
];

const unidades = ['un', 'cx', 'ser', 'pct', 'ml', 'l', 'par', 'kit'];

const formularioVazio = {
  nome: '',
  categoria: '',
  unidade_medida: '',
  qtd_disponivel: '',
  qtd_minima: '',
  data_validade: '',
  fornecedor: '',
  observacoes: '',
};

function validar(formulario, editando) {
  const erros = {};

  const numericos = editando ? ['qtd_minima'] : ['qtd_disponivel', 'qtd_minima'];  // se tiver editando verifica so min, se nao disp e min
  const obrigatorios = ['nome', 'categoria', 'unidade_medida', ...numericos];

  obrigatorios.forEach((campo) => {  // percorre os campos do form
    const valor = String(formulario[campo]).trim();  // pega o valor do campo atual do form
    if (valor === '') {
      erros[campo] = 'Este campo é obrigatório.';
    }
  });

  numericos.forEach((campo) => {
    const numero = Number(formulario[campo]);
    const numeroInvalido = !Number.isInteger(numero) || numero < 0;

    if (numeroInvalido) {  
      erros[campo] = 'Informe um número inteiro igual ou maior que zero.';
    }
  });

  return erros;
}

function criarFormularioInicial(material) {
  if (material === null) {
    return formularioVazio;
  }

  return {
    nome: String(material.nome ?? ''),
    categoria: String(material.categoria ?? ''),
    unidade_medida: String(material.unidade_medida ?? ''),
    qtd_disponivel: String(material.qtd_disponivel ?? ''),
    qtd_minima: String(material.qtd_minima ?? ''),
    data_validade: String(material.data_validade ?? ''),
    fornecedor: String(material.fornecedor ?? ''),
    observacoes: String(material.observacoes ?? ''),
  };
}

export default function NovoMaterial({
  material = null,
  onClose,
  onSave,
  onDelete,
}) {
  const editando = material !== null;

  const [formulario, setFormulario] = useState(() => criarFormularioInicial(material));
  const [erros, setErros] = useState({});
  const [erroApi, setErroApi] = useState('');
  const [salvando, setSalvando] = useState(false);

  function atualizarCampo(evento) {
    const { name, value } = evento.target;

    setFormulario((atual) => ({ ...atual, [name]: value }));
    setErros((atuais) => ({ ...atuais, [name]: '' }));
    setErroApi('');
  }

  async function salvar(evento) {
    evento.preventDefault();

    const novosErros = validar(formulario, editando);
    if (Object.keys(novosErros).length > 0) {
      setErros(novosErros);
      return;
    }

    const dados = {
      nome: formulario.nome.trim(),
      categoria: formulario.categoria,
      unidade_medida: formulario.unidade_medida,
      qtd_minima: Number(formulario.qtd_minima),
      data_validade: formulario.data_validade || null,
      fornecedor: formulario.fornecedor.trim() || null,
      observacoes: formulario.observacoes.trim() || null,
    };

    if (!editando) {
      dados.qtd_disponivel = Number(formulario.qtd_disponivel);
    }

    setSalvando(true);
    try {
      await onSave(dados);
    } catch (e) {
      setErroApi(mensagemDeErro(e, 'Erro ao salvar material.'));
      setSalvando(false);
    }
  }

  async function excluir() {
    if (!editando) return;

    const confirmado = window.confirm(
      `Tem certeza que deseja excluir "${material.nome}" do estoque?`
    );
    if (!confirmado) return;

    setSalvando(true);
    try {
      await onDelete(material.id_material);
    } catch (e) {
      setErroApi(mensagemDeErro(e, 'Erro ao excluir material.'));
      setSalvando(false);
    }
  }

  return (
    <Modal show onHide={onClose} centered>
      <Form onSubmit={salvar} noValidate>
        <Modal.Header closeButton>
          <div>
            <Modal.Title as="h2" className="fs-5 fw-bold">
              {material ? 'Editar Material' : 'Novo Material'}
            </Modal.Title>
            <small className="text-secondary">
              {material ? 'Atualizar material do estoque' : 'Cadastrar material no estoque'}
            </small>
          </div>
        </Modal.Header>

        <Modal.Body>
          {erroApi && <Alert variant="danger" className="py-2">{erroApi}</Alert>}

          <Campo
            id="novo-material-nome"
            name="nome"
            label="Nome do Material"
            obrigatorio
            placeholder="Ex: Luvas descartáveis P"
            value={formulario.nome}
            onChange={atualizarCampo}
            erro={erros.nome}
          />

          <Row>
            <Col sm={6}>
              <Campo
                id="novo-material-categoria"
                name="categoria"
                label="Categoria"
                obrigatorio
                tipo="select"
                value={formulario.categoria}
                onChange={atualizarCampo}
                erro={erros.categoria}
              >
                <option value="">Selecione...</option>
                  {categorias.map((categoria) => (
                    <option key={categoria} value={categoria}> {categoria} </option>
                  ))}
              </Campo>
            </Col>
            <Col sm={6}>
              <Campo
                id="novo-material-unidade"
                name="unidade_medida"
                label="Unidade"
                obrigatorio
                tipo="select"
                value={formulario.unidade_medida}
                onChange={atualizarCampo}
                erro={erros.unidade_medida}
              >
                <option value="">Selecione...</option>
                  {unidades.map((unidade) => (
                    <option key={unidade} value={unidade}> {unidade} </option>
                  ))}
              </Campo>
            </Col>
          </Row>

          <Row>
            {!material && (
              <Col sm={6}>
                <Campo
                  id="novo-material-quantidade"
                  name="qtd_disponivel"
                  label="Quantidade Inicial"
                  obrigatorio
                  type="number"
                  min="0"
                  step="1"
                  value={formulario.qtd_disponivel}
                  onChange={atualizarCampo}
                  erro={erros.qtd_disponivel}
                />
              </Col>
            )}
            <Col sm={6}>
              <Campo
                id="novo-material-minimo"
                name="qtd_minima"
                label="Estoque Mínimo"
                obrigatorio
                type="number"
                min="0"
                step="1"
                value={formulario.qtd_minima}
                onChange={atualizarCampo}
                erro={erros.qtd_minima}
              />
            </Col>
          </Row>

          <Row>
            <Col sm={6}>
              <Campo
                id="novo-material-validade"
                name="data_validade"
                label="Data de Validade"
                type="date"
                value={formulario.data_validade}
                onChange={atualizarCampo}
              />
            </Col>
            <Col sm={6}>
              <Campo
                id="novo-material-fornecedor"
                name="fornecedor"
                label="Fornecedor"
                placeholder="Nome do fornecedor"
                value={formulario.fornecedor}
                onChange={atualizarCampo}
              />
            </Col>
          </Row>

          <Campo
            id="novo-material-observacoes"
            name="observacoes"
            label="Observações"
            tipo="textarea"
            rows={3}
            placeholder="Informações adicionais..."
            value={formulario.observacoes}
            onChange={atualizarCampo}
            className="mb-0"
          />
        </Modal.Body>

        <Modal.Footer>
          {material && (
            <Button variant="outline-danger" className="me-auto" onClick={excluir} disabled={salvando}>
              Excluir Material
            </Button>
          )}
          <Button variant="outline-secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={salvando}>
            {salvando ? 'Salvando...' : material ? 'Salvar Alterações' : 'Cadastrar Material'}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}