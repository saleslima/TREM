# Alerta Estação SP

PWA mobile para escolher uma estação das linhas metropolitanas de São Paulo e disparar um alerta com som, vibração e aviso visual quando o celular estiver a aproximadamente 200 metros do destino.

## Recursos incluídos

- Página mobile/PWA pronta para GitHub Pages
- Base inicial de estações com `lat` e `lon`
- Linhas 7-Rubi, 8-Diamante, 9-Esmeralda, 10-Turquesa, 11-Coral, 12-Safira e 13-Jade
- Busca por estação
- Filtro por linha
- Escolha de estação de destino
- Permissão de localização via navegador
- Cálculo de distância por fórmula de Haversine
- Mapa em tempo real com sua posição, estação escolhida, linha de deslocamento e raio de alerta
- Botão para centralizar o mapa
- Link para abrir a rota no Google Maps
- Disparo de alarme quando entrar no raio configurado, por padrão 200 metros
- Som, vibração e alerta visual
- Botão para parar alarme
- Botão para parar monitoramento
- Preferências salvas em `localStorage`
- Service Worker para cache básico/offline
- Manifest para instalação como PWA

## Arquivos

```text
.
├── index.html
├── styles.css
├── app.js
├── manifest.webmanifest
├── service-worker.js
├── data/
│   └── stations.js
└── assets/
    ├── icon-192.png
    └── icon-512.png
```

## Como hospedar no GitHub Pages

1. Crie um repositório no GitHub, por exemplo `alerta-estacao-sp`.
2. Faça upload de todos os arquivos e pastas deste projeto para a raiz do repositório.
3. Vá em **Settings > Pages**.
4. Em **Build and deployment**, selecione:
   - Source: `Deploy from a branch`
   - Branch: `main`
   - Folder: `/root`
5. Salve.
6. Aguarde o GitHub gerar a URL pública.

A geolocalização precisa de HTTPS. O GitHub Pages já fornece HTTPS, então é adequado para este tipo de PWA.

## Como usar no celular

1. Abra a URL do GitHub Pages no celular.
2. Toque em “Adicionar à tela inicial” ou “Instalar app”, se o navegador oferecer essa opção.
3. Escolha a estação de destino.
4. O mapa mostra a estação escolhida e o raio de alerta.
5. Toque em **Iniciar alerta**.
6. Permita o acesso à localização.
7. A posição do usuário passa a se mover no mapa em tempo real, com linha até o destino.
8. Mantenha o GPS ligado e a página aberta durante a viagem.

## Observações importantes

- A localização em navegador não roda de forma garantida com o app fechado ou com a aba suspensa pelo sistema operacional.
- Para melhorar a chance de funcionamento, o app ativa a opção “Manter tela ativa” quando o navegador suporta Wake Lock.
- A vibração depende do navegador e do aparelho. Em alguns celulares ela pode não funcionar.
- A base `data/stations.js` é uma base inicial. Antes de uso público em produção, revise as coordenadas com uma fonte oficial ou uma base geográfica confiável.
- O alerta considera a precisão do GPS e pode disparar um pouco antes do raio exato para reduzir o risco de perda da estação.
- O mapa usa Leaflet com tiles do OpenStreetMap carregados pela internet. O alarme e a lista de estações continuam funcionando mesmo se o mapa não carregar.
- O link “Abrir no Google Maps” abre uma rota externa até a estação selecionada, quando o navegador permitir.

## Como alterar estações

Edite o arquivo:

```text
data/stations.js
```

Formato de cada item:

```js
{
  id: "bras",
  name: "Brás",
  lines: ["10", "11", "12"],
  city: "São Paulo",
  lat: -23.544917,
  lon: -46.616052,
  integrations: ["Metrô Linha 3-Vermelha"]
}
```

## Privacidade

O app não envia a localização para servidor. O cálculo é feito no próprio celular. O `localStorage` salva somente:

- estação selecionada;
- filtro escolhido;
- busca digitada;
- preferências de som, vibração, tela ativa e raio;
- última posição lida pelo GPS.

## Limitação técnica

Este projeto é uma PWA estática. Para alerta em segundo plano com o celular bloqueado ou app fechado, normalmente seria necessário app nativo Android/iOS ou recursos de plataforma que navegadores móveis limitam por privacidade e economia de bateria.
