# forma. — Objetos vivos em 3D

Realidade aumentada no navegador com Three.js/WebGL, modelos 3D texturizados e MediaPipe Hand Landmarker. Cada superfície possui amostras de posição, cor e normal pré-calculadas: no modo de partículas, o mesmo objeto pode ser desintegrado e recomposto. O modo Canvas é uma alternativa por amostras de superfície quando WebGL não está disponível.

## Como usar

- Ative a câmera e conceda a permissão. Todos os filtros usam a mesma área da câmera. Estale o polegar contra o dedo médio para alternar: **Objetos 3D → Portal dimensional → Desenho no ar → Objetos 3D**. O nome discreto no canto da imagem também funciona como botão de troca.
- O estalo é reconhecido visualmente. Se desejar, ative o botão **Estalos: ativar som** e autorize o microfone para reforçar a detecção acústica local; a câmera funciona sem ele.
- Faça uma pinça com polegar e indicador para pegar o objeto e movê-lo. Solte a pinça para deixá-lo flutuando na posição atual. Faça uma nova pinça perto dele para voltar a movimentá-lo. Uma segunda pinça ajusta a escala e a rotação.
- Abra a mão livre para desintegrar o objeto e feche-a para formar o próximo: **flores → carro → lanterna → abacate → flores**. Com o objeto flutuando, faça o gesto perto dele.
- Estenda apenas o indicador para desenhar no ar. Passe a palma aberta sobre os traços para apagar somente a região tocada. A cor e a espessura podem ser alteradas no painel. O gesto de apagar tem prioridade sobre a transformação quando a palma passa sobre o desenho.
- Faça dois L com os polegares e indicadores, em cantos opostos, para abrir o portal dimensional. A superfície acompanha as mãos, estica e torce à medida que você as move. Não é necessário fotografar um fundo vazio.
- Sem câmera, use os botões de demonstração do portal, do desenho e das partículas.

A câmera e o microfone opcional só são ligados com autorização. A imagem e o som são processados no dispositivo e não são gravados ou transmitidos.

## Modelos 3D

Os modelos abaixo foram obtidos do repositório público [Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets) sob licença [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/). As texturas foram compactadas, partes não utilizadas foram removidas da cena, a malha do carro foi simplificada e as partículas foram extraídas das superfícies dos modelos para viabilizar o desempenho no navegador.

- [Glass Vase with Flowers](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/GlassVaseFlowers)
- [Toy Car](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/ToyCar)
- [Lantern](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Lantern)
- [Avocado](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Avocado)

## Executar

Site: https://player22-code.github.io/Camera/

Para execução local:

```sh
python -m http.server 8080
```

Abra http://localhost:8080. É necessário internet para carregar as bibliotecas e o modelo de rastreamento. A precisão e o desempenho dependem do dispositivo e da iluminação.
