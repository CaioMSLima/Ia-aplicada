import tf from '@tensorflow/tfjs-node';
async function trainModel(inputXs, outputYs) {
    const model = tf.sequential();

    // Primeira camada da rede:
    // Entrada de 7 posições (idade, 3 cores e 3 localidades) 

    // 80 neuronios = aqui coloquei tudo isso por ter pouca base de treino
    // quanto mais dados, mais complexo pode ser o modelo, ou seja, 
    // quanto mais neuronios, mais complexa a rede, mais dados de treino são necessários para evitar overfitting
    // e consequentemente, mais processamento e tempo de treino vai usar

    // A ReLU age como filtro:
    // É como se ela deixasse somente os dados interessantes seguirem viagem para a rede
    // Se a infromação chegou nesse neuronio é positiva, passa para frente!
    // se for zero ou negativa, pode jogar fora, não tem valor para o modelo aprender

    model.add(tf.layers.dense({ inputShape: [7], units: 80, activation: 'relu' }));

    // Saída: 3 neuronios
    // Um para cada categoria (premium, medium, basic) 

    // activation: softmax normaliza a saida em provabilidades

    model.add(tf.layers.dense({ units: 3, activation: 'softmax' }));
    
    // Compilando o modelo
    // optmizer Adam (Adaptive Moment Estimation)
    // é o treinador pessoal do moderno para redes neurais:
    // ajusta os pessos de forma eficiente e inteligente
    // aprende com o hitórico de erro e acertos

    // loss: categoricalCrossentropy
    // Ele compara o que o modelo "acha" (os scores de cada categoria)
    // com a resposta certa
    // a categoria premion smepre será [1,0,0]

    // quanto mais distante da previsão do modelo da reposta correta
    // maior o erro(loss)
    // Exemplo classico: classificação de imagens, recomendação, categorização de user
    // qualquer coisa em que a resposta certa é "apenas uma entre várias possíveis"

    model.compile({
            optimizer: 'adam', 
            loss:'categoricalCrossentropy',
            metrics: ['accuracy']
        });

    // Treinamento do modelo
    // verbose: desabilita o log interno (e  usa só o callback)
    // epochs: quantidade de vezes que vai rodar no dataset
    // shuffle: embaralha os dados, para evitar viés

    await model.fit(
        inputXs,
        outputYs,
        {
            verbose: 0,
            epochs: 100,
            shuffle: true,
            callbacks:{
                // onEpochEnd: (epoch, log) => console.log(
                //     `Epoch: ${epoch}: loss ${log.loss}`
                // )
            }
        }
    )

    return model
}

async function predict (model, pessoa){
    // transforma o arrray js para tensor (tfjs)
    // 2d pq é um array de arrys
    const tfInput = tf.tensor2d(pessoa)

    // Faz a predição (output será um vetoe de 3 provabilidades)
    const pred = model.predict(tfInput);
    const predArray = await pred.array()
    console.log(predArray[0])

    return predArray[0].map((prob,index) => ({prob, index}));
    
}
// Exemplo de pessoas para treino (cada pessoa com idade, cor e localização)
// const pessoas = [
//     { nome: "Erick", idade: 30, cor: "azul", localizacao: "São Paulo" },
//     { nome: "Ana", idade: 25, cor: "vermelho", localizacao: "Rio" },
//     { nome: "Carlos", idade: 40, cor: "verde", localizacao: "Curitiba" }
// ];

// Vetores de entrada com valores já normalizados e one-hot encoded
// Ordem: [idade_normalizada, azul, vermelho, verde, São Paulo, Rio, Curitiba]
// const tensorPessoas = [
//     [0.33, 1, 0, 0, 1, 0, 0], // Erick
//     [0, 0, 1, 0, 0, 1, 0],    // Ana
//     [1, 0, 0, 1, 0, 0, 1]     // Carlos
// ]

// Usamos apenas os dados numéricos, como a rede neural só entende números.
// tensorPessoasNormalizado corresponde ao dataset de entrada do modelo.
const tensorPessoasNormalizado = [
    [0.33, 1, 0, 0, 1, 0, 0], // Erick
    [0, 0, 1, 0, 0, 1, 0],    // Ana
    [1, 0, 0, 1, 0, 0, 1]     // Carlos
]

// Labels das categorias a serem previstas (one-hot encoded)
// [premium, medium, basic]
const labelsNomes = ["premium", "medium", "basic"]; // Ordem dos labels
const tensorLabels = [
    [1, 0, 0], // premium - Erick
    [0, 1, 0], // medium - Ana
    [0, 0, 1]  // basic - Carlos
];

// Criamos tensores de entrada (xs) e saída (ys) para treinar o modelo
const inputXs = tf.tensor2d(tensorPessoasNormalizado);
const outputYs = tf.tensor2d(tensorLabels);

// quanto mais dado melhor!
// assim o algoritimo consegue entender melhor os padrões complexos dos dados
const model = await trainModel(inputXs, outputYs);

const pessoa = { nome: 'caio', idade: 28, cor: 'verde', localizacao:"Curitiba"}
// Normalizando a idade da nova pessoa usando o mesmo padrão do treino
// Exemplo: idade_min = 25, idade_max = 40, então 28-25 /(40 - 25) = 0.2

const pessoaTensorNormalizada = [[
    0.2, // idade normalizada
    0, // cor azul
    0, // cor vermelho
    1, // cor verde
    0, // localizacão São Paulo
    0, // localizacão Rio
    1, // localizacão Curitiba
]]

const predictions = await predict(model, pessoaTensorNormalizada);
const result = predictions
    .sort((a,b) => b.prob - a.prob)
    .map(p => `${labelsNomes[p.index]} (${(p.prob * 100).toFixed(2)}%) `)
    .join('\n')

console.log(result)