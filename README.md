# forma. — Objetos vivos em 3D

Realidade aumentada no navegador com Three.js/WebGL, modelos 3D texturizados e MediaPipe Hand Landmarker. Cada superfície possui amostras de posição, cor e normal pré-calculadas: no modo de partículas, o mesmo objeto pode ser desintegrado e recomposto. O modo Canvas é uma alternativa por amostras de superfície quando WebGL não está disponível.

## Como usar

- Ative a câmera e conceda a permissão. Faça uma pinça com polegar e indicador para segurar o objeto. Ele permanece nessa mão; solte para escondê-lo. Uma segunda pinça pode ajustar a escala e a rotação.
- Feche a mão livre para desintegrar o objeto. Mantenha o punho fechado para conservar a nuvem de partículas.
- Abra a mesma mão livre para formar o próximo objeto: **flores → carro → lanterna → abacate → flores**. Repita em looping.
- Sem câmera, os botões Desintegrar e Próximo objeto permitem testar a transformação.

A câmera só é ligada com autorização. Os frames são processados no dispositivo e não são gravados ou transmitidos.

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
