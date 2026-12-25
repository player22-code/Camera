# forma. — Laboratório de gestos 3D

Experimento de realidade aumentada no navegador, com Three.js/WebGL e MediaPipe Hand Landmarker. As formas são geradas proceduralmente: flora, orbe, órbita e cristal. Entre 5.500 e 21.000 partículas, conforme a tela e o renderizador. WebGL quando disponível ou Canvas como alternativa.

## Como usar

- No modo demonstração, arraste para mover e use a roda do mouse ou uma pinça com dois dedos na tela para ampliar.
- Pressione **Ativar câmera**, conceda a permissão e aguarde o modelo inicializar.
- Junte polegar e indicador para mostrar a forma e mover o objeto. Solte para escondê-lo; a pinça que iniciou o movimento permanece como âncora.
- Faça uma segunda pinça para ajustar escala e rotação sem mover o objeto da primeira mão.
- Abra e feche a mão livre para trocar entre Flora, Orbe, Órbita e Cristal. Com uma só mão, faça a troca e volte a fazer pinça para ver o novo objeto. As transições duram 280 ms. Os botões de desintegração e reconstrução continuam disponíveis.
- Também é possível usar os controles visuais para mudar de objeto, paleta, brilho e tamanho.

A câmera só é ligada mediante ação explícita e permissão do navegador. A aplicação não grava, armazena nem transmite as imagens; as dependências e o modelo de visão são baixados pela internet e a inferência acontece localmente.

## Executar

Abra o site publicado por GitHub Pages através de HTTPS. Para desenvolvimento local:

```sh
python -m http.server 8080
```

Acesse http://localhost:8080.

## Publicar no GitHub Pages

Em **Settings → Pages → Build and deployment**, escolha **Deploy from a branch**, selecione **main** e **/(root)**, e clique **Save**. Após a publicação, o endereço será https://player22-code.github.io/Camera/.

A qualidade e responsividade do rastreamento dependem da iluminação, posição das mãos, desempenho do dispositivo e compatibilidade com WebGL/câmera. É necessário acesso à internet para baixar as bibliotecas e o modelo.
