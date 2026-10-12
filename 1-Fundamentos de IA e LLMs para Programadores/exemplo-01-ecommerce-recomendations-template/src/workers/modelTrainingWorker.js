import 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js';
import { workerEvents } from '../events/constants.js';

console.log('Model training worker initialized');
let _globalCtx = {};
let _model = null

//Indica qual parametro tem mais peso nas recomendações
const WEIGHTS = {
    category: 0.4,
    color: 0.3,
    price: 0.2,
    age: 0.1
};

// Nomalize continuous values (price, age) to 0-1 range
// Why? keeps all features balanced so no one dominates training
// Formula (val - min) / max - min
// Example: price = 129.99, minPrice = 39.99, maxPrice = 199.99 -> 0.56

const normalize = (value, min, max) => (value - min) / ((max - min) || 1);
function makeContext(products, users) {
    const ages = users.map(u => u.age);
    const prices = products.map(p => p.price);

    const minAge = Math.min(...ages);
    const maxAge = Math.max(...ages);

    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);

    const colors = Array.from(new Set(products.map(p => p.color)));
    const categories = Array.from(new Set(products.map(p => p.category)));

    const colorsIndex = Object.fromEntries(
        colors.map((color, index) => {
            return [color, index]
        }));

    const categoriesIndex = Object.fromEntries(
        categories.map((category, index) => {
            return [category, index]
        }));

    // Computar a média de idade dos compradores por produto
    // (ajuda a personalizar)
    const midAge = (minAge + maxAge) / 2;
    const ageSums = {};
    const ageCountes = {};

    users.forEach(user => {
        user.purchases.forEach(p => {
            ageSums[p.name] = (ageSums[p.name] || 0) + user.age
            ageCountes[p.name] = (ageCountes[p.name] || 0) + 1
        })
    })

    const productAvgAgeNorm = Object.fromEntries(
        products.map(product => {
            const avg = ageCountes[product.name] ?
                ageSums[product.name] / ageCountes[product.name] : midAge
            return [product.name, normalize(avg, minAge, maxAge)]

        })
    )

    return {
        products,
        users,
        colorsIndex,
        categoriesIndex,
        minAge,
        maxAge,
        minPrice,
        maxPrice,
        numCategories: categories.length,
        numColors: colors.length,
        // price + age + colors + categories
        dimentions: 1 + 1 + categories.length + colors.length,
        productAvgAgeNorm
    }
}

// oneHot Representa uma categoria usando um vetor onde apenas uma posição vale 1
// e todas as outras valem 0. Ex.: cor="verde" em [azul, vermelho, verde] => [0, 0, 1]
// tf.oneHot(index, length):
// Cria automaticamente esse vetor.
// Ex.: oneHot(1, 3) => [0, 1, 0]
// cast('float32'): Converte os valores para decimal (0.0 e 1.0).
// mul(weight): Multiplica a posição ativa pelo peso informado.
// Ex.: [0, 1, 0] * 2 => [0, 2, 0]
const oneHotWeighted = (index, length, weight) => {
    return tf.oneHot(index, length).cast('float32').mul(weight)
}


function encodeProduct(product, context) {
    //normalizando dados para ficar de 0 a 1 e aplicar o peso na recomendação
    const price = tf.tensor1d([
        normalize(product.price, context.minPrice, context.maxPrice) * WEIGHTS.price
    ])
    // mesmo que um array simples 
    const age = tf.tensor1d([
        (context.productAvgAgeNorm[product.name] ?? 0.5) * WEIGHTS.age
    ])

    const category = oneHotWeighted(
        context.categoriesIndex[product.category],
        context.numCategories,
        WEIGHTS.category
    )

    const color = oneHotWeighted(
        context.colorsIndex[product.color],
        context.numColors,
        WEIGHTS.color
    )

    return tf.concat1d([price, age, category, color])

}

function encodeUser(user, context) {
    // tf.stack Junta vários tensores em um único tensor.
    //Antes: Tensor A = [0.1, 0.5, 0.2]  Depois: [[0.1, 0.5, 0.2],
    //       Tensor B = [0.2, 0.8, 0.1]           [0.2, 0.8, 0.1],
    //        Tensor C = [0.3, 0.4, 0.7]          [0.3, 0.4, 0.7]]

    // .mean(0) O 0 significa Calcule a média olhando as linhas de 3 arrays 
    // vira um array com cada coisa representado amédia naquela linha

    // reshape: Reorganize os dados para um novo formato (shape), sem alterar os valores, 
    // valor de arrays 1 e itens nele fica com o valor de context.dimentions

    if (user.purchases.length) {
        return tf.stack(
            user.purchases.map(product => {
                return encodeProduct(product, context)
            })).mean(0).reshape([1, context.dimentions]);
    }

    // usuários sem compra
    return tf.concat1d(
        [
            tf.zeros([1]),// preço é ignorado
            tf.tensor1d([
                normalize(user.age, context.minAge, context.maxAge) * WEIGHTS.age
            ]),
            tf.zeros([context.numCategories]), // categoria ignorada
            tf.zeros([context.numColors])
        ]
    ).reshape([1, context.dimentions])
}

function createTrainingData(context) {
    const inputs = []
    const labels = []
    context.users
        .filter(u => u.purchases.length)
        .forEach(user => {
            const userVector = encodeUser(user, context).dataSync()
            context.products.forEach(product => {
                const productVector = encodeProduct(product, context).dataSync();

                const label = user.purchases.some(
                    purchase => purchase.name === product.name ? 1 : 0
                )

                //combinar user + product
                inputs.push([...userVector, ...productVector])
                labels.push(label)
            })
        })

    return {
        xs: tf.tensor2d(inputs),
        ys: tf.tensor2d(labels, [labels.length, 1]),
        inputDimention: context.dimentions * 2
        //tamanho = userVector + o productVector
    }
}

// ====================================================================
// 📌 Exemplo de como um usuário é ANTES da codificação
// ====================================================================
/*
const exampleUser = {
    id: 201,
    name: 'Rafael Souza',
    age: 27,
    purchases: [
        { id: 8, name: 'Boné Estiloso', category: 'acessórios', price: 39.99, color: 'preto' },
        { id: 9, name: 'Mochila Executiva', category: 'acessórios', price: 159.99, color: 'cinza' }
    ]
};
*/

// ====================================================================
// 📌 Após a codificação, o modelo NÃO vê nomes ou palavras.
// Ele vê um VETOR NUMÉRICO (todos normalizados entre 0–1).
// Exemplo: [preço_normalizado, idade_normalizada, cat_one_hot..., cor_one_hot...]
//
// Suponha categorias = ['acessórios', 'eletrônicos', 'vestuário']
// Suponha cores      = ['preto', 'cinza', 'azul']
//
// Para Rafael (idade 27, categoria: acessórios, cores: preto/cinza),
// o vetor poderia ficar assim:
//
// [
//   0.45,            // peso do preço normalizado
//   0.60,            // idade normalizada
//   1, 0, 0,         // one-hot de categoria (acessórios = ativo)
//   1, 0, 0          // one-hot de cores (preto e cinza ativos, azul inativo)
// ]
//
// São esses números que vão para a rede neural.
// ====================================================================



// ====================================================================
// 🧠 Configuração e treinamento da rede neural
// ====================================================================

async function configureNeuralNetAndTrain(trainData) {
    // Ela cria uma rede neural sequencial.
    // Significa que as camadas serão executadas em sequência:
    const model = tf.sequential();

    // Camada de entrada
    // - inputShape: Número de features por exemplo de treino (trainData.inputDim)
    //   Exemplo: Se o vetor produto + usuário = 20 números, então inputDim = 20
    // - units: 128 neurônios (muitos "olhos" para detectar padrões)
    // - activation: 'relu' (mantém apenas sinais positivos, ajuda a aprender padrões não-lineares)
    // - dense: Todo neurônio da camada atual está conectado a todos os neurônios da camada anterior.

    model.add(
        tf.layers.dense({
            inputShape: [trainData.inputDimention],
            units: 128,
            activation: 'relu'
        })
    )

    // Camada oculta 1
    // - 64 neurônios (menos que a primeira camada: começa a comprimir informação)
    // - activation: 'relu' (ainda extraindo combinações relevantes de features)
    model.add(
        tf.layers.dense({
            units: 64,
            activation: 'relu'
        })
    )

    // Camada oculta 2
    // - 32 neurônios (mais estreita de novo, destilando as informações mais importantes)
    //   Exemplo: De muitos sinais, mantém apenas os padrões mais fortes
    // - activation: 'relu'
    model.add(
        tf.layers.dense({
            units: 32,
            activation: 'relu'
        })
    )

    // Camada de saída
    // - 1 neurônio porque vamos retornar apenas uma pontuação de recomendação
    // - activation: 'sigmoid' comprime o resultado para o intervalo 0–1
    //   Exemplo: 0.9 = recomendação forte, 0.1 = recomendação fraca
    model.add(
        tf.layers.dense({ units: 1, activation: 'sigmoid' })
    )

    // Compile:
    // optimizer = ajusta os pesos da rede (Adam)
    // loss = calcula o erro (binaryCrossentropy para 2 classes)
    // metrics = métricas exibidas durante o treino (accuracy = taxa de acerto)
    model.compile({
        optimizer: tf.train.adam(0.01),
        loss: 'binaryCrossentropy',
        metrics: ['accuracy']
    })

    // Treina a rede neural usando xs (entradas) e ys (respostas corretas).
    // epochs: quantidade de passagens pelo dataset.
    // batchSize: quantidade de registros processados por vez.
    // shuffle: embaralha os dados antes de cada época.
    // onEpochEnd: executa ao final de cada época e envia métricas de treino.
    await model.fit(trainData.xs, trainData.ys, {
        epochs: 100,
        batchSize: 32,
        shuffle: true,
        callbacks: {
            onEpochEnd: (epoch, logs) => {
                postMessage({
                    type: workerEvents.trainingLog,
                    epoch: epoch,
                    loss: logs.loss,
                    accuracy: logs.acc
                });
            }
        }
    })

    return model;
}
async function trainModel({ users }) {
    console.log('Training model with users:', users)

    postMessage({ type: workerEvents.progressUpdate, progress: { progress: 50 } });
    const products = await (await fetch('/data/products.json')).json();

    const context = makeContext(products, users);
    // dataSync(): extrai os valores de um Tensor para um Float32Array.
    // Muito usado para ler previsões e resultados do TensorFlow.
    context.productVectors = products.map(product => {
        return {
            name: product.name,
            meta: { ...product },
            vector: encodeProduct(product, context).dataSync()
        }
    })

    _globalCtx = context

    const trainData = createTrainingData(context)
    _model = await configureNeuralNetAndTrain(trainData)

    postMessage({ type: workerEvents.progressUpdate, progress: { progress: 100 } });
    postMessage({ type: workerEvents.trainingComplete });



}
function recommend(user) {
    if (!_model) return;
    const context = _globalCtx
    // 1️⃣ Converta o usuário fornecido no vetor de features codificadas
    //    (preço ignorado, idade normalizada, categorias ignoradas) caso o usuário não tenha compra
    //    Isso transforma as informações do usuário no mesmo formato numérico
    //    que foi usado para treinar o modelo.

    const userVector = encodeUser(user, context).dataSync()

    // Em aplicações reais:
    //  Armazene todos os vetores de produtos em um banco de dados vetorial (como Postgres, Neo4j ou Pinecone)
    //  Consulta: Encontre os 200 produtos mais próximos do vetor do usuário
    //  Execute _model.predict() apenas nesses produtos

    // 2️⃣ Crie pares de entrada: para cada produto, concatene o vetor do usuário
    //    com o vetor codificado do produto.
    //    Por quê? O modelo prevê o "score de compatibilidade" para cada par (usuário, produto).

    const inputs = context.productVectors.map(({ vector }) => {
        return [...userVector, ...vector]
    })

    // 3️⃣ Converta todos esses pares (usuário, produto) em um único Tensor.
    //    Formato: [numProdutos, inputDim]
    const inputTensor = tf.tensor2d(inputs);

    // 4️⃣ Rode a rede neural treinada em todos os pares (usuário, produto) de uma vez.
    //    O resultado é uma pontuação para cada produto entre 0 e 1.
    //    Quanto maior, maior a probabilidade do usuário querer aquele produto.
    const predictions = _model.predict(inputTensor);

    // 5️⃣ Extraia as pontuações para um array JS normal.
    const scores = predictions.dataSync();

    const recomendations = context.productVectors.map((item, index) => {
        return {
            ...item.meta,
            name: item.name,
            score: scores[index] // previsão do modela para este produto
        }
    })

    const sortedItems = recomendations.sort((a, b) => b.score - a.score);

    // 8️⃣ Envie a lista ordenada de produtos recomendados
    //    para a thread principal (a UI pode exibi-los agora).

    postMessage({
        type: workerEvents.recommend,
        user,
        recommendations: sortedItems
    });
}


const handlers = {
    [workerEvents.trainModel]: trainModel,
    [workerEvents.recommend]: d => recommend(d.user),
};

self.onmessage = e => {
    const { action, ...data } = e.data;
    if (handlers[action]) handlers[action](data);
};
