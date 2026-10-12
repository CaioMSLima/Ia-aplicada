importScripts('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@latest');
// yolov5n_web_model é um modelo de inteligência artificial que identifica objetos em imagens.
// YOLOv5 = algoritmo de detecção de objetos.
// n (Nano) = versão menor e mais rápida.
// web_model = adaptado para rodar no navegador.

const MODEL_PATH = `yolov5n_web_model/model.json`;
const LABELS_PATH = `yolov5n_web_model/labels.json`;

const INPUT_MODEl_DIMENTIONS = 640
const CLASS_THRESHOLD = 0.4

let _labels = [];
let _model = null;

async function loadModelAndeLabels() {
    await tf.ready()

    _labels = await (await fetch(LABELS_PATH)).json()
    _model = await tf.loadGraphModel(MODEL_PATH)

    // É feito isso pq a primeira vez demora para carregar e salvar as coisa em cash
    //Aquecimento
    const dummyInput = tf.ones(_model.inputs[0].shape)
    await _model.executeAsync(dummyInput)
    tf.dispose(dummyInput)

    postMessage({ type: 'model-loaded' })
}

/**
 * Pré-processa a imagem para o formato aceito pelo YOLO:
 * - tf.browser.fromPixels(): converte ImageBitmap/ImageData para tensor [H, W, 3]
 * - tf.image.resizeBilinear(): redimensiona para [INPUT_DIM, INPUT_DIM]
 * - .div(255): normaliza os valores para [0, 1]
 * - .expandDims(0): adiciona dimensão batch [1, H, W, 3]
 *
 * Uso de tf.tidy():
 * - Garante que tensores temporários serão descartados automaticamente,
 *   evitando vazamento de memória.
 */
function preprocessImage(input) {
    return tf.tidy(() => {
        const image = tf.browser.fromPixels(input);

        return tf.image
            .resizeBilinear(image, [INPUT_MODEl_DIMENTIONS, INPUT_MODEl_DIMENTIONS])
            .div(255)
            .expandDims(0)
    })
}

async function runInference(tensor) {
    const output = await _model.executeAsync(tensor)
    tf.dispose(tensor)

    // Assume que as 3 primeiras saidas são:
    // Caixas (boxes), pontuações (scores) e classes
    const [boxes, scores, classes] = output.slice(0, 3)

    // Promise.all(): executa várias operações assíncronas em paralelo.
    // data(): extrai os valores de um Tensor de forma assíncrona.

    const [boxesData, scoresData, classesData] = await Promise.all(
        [
            boxes.data(),
            scores.data(),
            classes.data()
        ]
    )
    // dispose(): libera a memória usada pelo Tensor.
    output.forEach(t => t.dispose())


    return {
        boxes: boxesData,
        scores: scoresData,
        classes: classesData

    }
}

/**
 * Filtra e processa as predições:
 * - Aplica o limiar de confiança (CLASS_THRESHOLD)
 * - Filtra apenas a classe desejada (exemplo: 'kite')
 * - Converte coordenadas normalizadas para pixels reais
 * - Calcula o centro do bounding box
 *
 * Uso de generator (function*):
 * - Permite enviar cada predição assim que processada, sem criar lista intermediária
 */
function* processPrediction({ boxes, scores, classes }, width, height) {
    for (let index = 0; index < scores.length; index++) {
        if (scores[index] < CLASS_THRESHOLD) continue

        const label = _labels[classes[index]];
        if (label !== 'kite') continue
        let  [x1, y1, x2, y2] = boxes.slice(index * 4, (index + 1) * 4)

        x1 *= width
        x2 *= width
        y1 *= height
        y2 *= height

        const boxWidth = x2 - x1
        const boxHeight = y2 - y1
        const centerX = x1 + boxWidth / 2
        const centerY = y1 + boxHeight / 2

        yield {
            x: centerX,
            y: centerY,
            score: (scores[index] * 100).toFixed(2)
        }
    }
}

loadModelAndeLabels()

self.onmessage = async ({ data }) => {
    if (data.type !== 'predict') return
    if (!_model) return

    const input = preprocessImage(data.image)
    const { width, height } = data.image

    const inferneceResults = await runInference(input)

    for (const prediction of processPrediction(inferneceResults, width, height)) {
        postMessage({
        type: 'prediction',
        ...prediction
    });
    }
};

console.log('🧠 YOLOv5n Web Worker initialized');
