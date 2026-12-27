# Controle financeiro

Site de uma página com login e dados no Firebase. Nenhum valor ou nome pessoal fica neste repositório.

| Arquivo | Para que serve |
|---|---|
| `index.html` | Telas e cálculos |
| `config.js` | Configuração do app web do Firebase (não é senha) |
| `firestore.rules` | Regra do banco: só o seu usuário lê e grava |
| `sw.js`, `manifest.webmanifest` | Abrir como aplicativo e sem internet |
| `apps-script/` | Backup semanal no Drive, e-mail e agenda |

## Instalação

### 1. Firebase
1. Em [console.firebase.google.com](https://console.firebase.google.com), crie um projeto novo. O Google Analytics não é necessário. Fique no plano Spark (grátis).
2. **Authentication**: comece e ative **E-mail/senha** e, se quiser, **Google**. Em *Usuários*, adicione o seu e-mail e senha e copie o **UID** que aparece.
3. **Firestore Database**: crie o banco na edição Standard, com o ID `(default)`, local `southamerica-east1` (São Paulo) e **modo de produção**. O local não pode ser mudado depois.
4. Na aba **Regras** do Firestore, cole o conteúdo de `firestore.rules` com o seu UID no lugar indicado e publique.
5. Em *Configurações do projeto > Seus aplicativos*, crie um app **Web** (`</>`), sem Firebase Hosting, e copie `apiKey`, `authDomain`, `projectId` e `appId` para `config.js`.
6. Em *Authentication > Configurações > Domínios autorizados*, adicione `guisilva301.github.io` (necessário para o login com Google). Se ativou o Google, troque `google: false` por `google: true` no `config.js`; sem isso, o botão não aparece.

### 2. GitHub Pages
No repositório: *Settings > Pages > Deploy from a branch*, ramo `main`, pasta `/ (root)`.

### 3. Backup no Drive e lembretes
1. Em [script.google.com](https://script.google.com), com a mesma conta Google do Firebase, crie um projeto e cole `Codigo.gs`. Em *Configurações do projeto*, mostre o arquivo `appsscript.json` e cole o deste repositório.
2. Preencha `PROJETO` com o ID do projeto do Firebase.
3. Execute `instalar` e autorize. Ele já faz o primeiro backup.

Todo domingo sai uma cópia para a pasta "Backups Financeiro". Todo dia, perto das 7h, chega um e-mail se houver conta vencendo, e os vencimentos dos próximos 90 dias entram no Google Agenda.

## Dados no Firestore

- `config/base`: bancos, cartões e plano de contas. Caixinha é um banco com `guarda` (id do banco onde o dinheiro está); guardar e resgatar são lançamentos do tipo `transferencia`. `config/agenda`: vencimentos lidos pelo Apps Script.
- `lancamentos/{id}`: um documento por lançamento, com valores em centavos. Excluir marca `apagado: true`.
- `anexos/{id}/partes/{n}`: comprovantes divididos em partes.
- `backups/{data}/partes/{n}`: cópia diária dos últimos 30 dias, mais o dia 1º de cada mês.

Depois do primeiro acesso, o aparelho lê do servidor só o que mudou desde a última vez. Assim o uso segue dentro das leituras grátis mesmo com anos de lançamentos.
