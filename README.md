# OTE spot (Tchéquie)

Czech day-ahead spot electricity prices (OTE) for Gladys Assistant: current price, day statistics, cheapest hours, scene triggers/actions and a dashboard widget. Czechia only, no account or API key.

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Status: in development. Follow the progress in the [issues](https://github.com/gboulvin/gladys-ote-spot-tchequie/issues).

## Install

From Gladys: **Integrations** → external integrations store → **OTE spot (Tchéquie)** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/gboulvin/gladys-ote-spot-tchequie · Open in a codespace: https://codespaces.new/gboulvin/gladys-ote-spot-tchequie

The Docker image is published by the **Release** workflow as `ghcr.io/gboulvin/gladys-ote-spot-tchequie:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
