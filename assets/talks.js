const TALKS = [
  {
    slug: "um-dominio-quatro-nuvens",
    date: "2026",
    title: { pt: "Um Domínio, Quatro Nuvens, Nenhuma Conta", en: "One Domain, Four Clouds, No Account" },
    summary: {
      pt: "Arquitetura hexagonal com Quarkus em AWS, Azure, Google Cloud e Oracle Cloud. Um domínio em Java puro, um contrato de testes que as quatro cumprem no Floci, e o que ele achou quando elas discordaram.",
      en: "Hexagonal architecture with Quarkus on AWS, Azure, Google Cloud and Oracle Cloud. One domain in plain Java, one test contract that the four keep on Floci, and what it found when they disagreed.",
    },
    speakers: "Matheus Oliveira",
  },
  {
    slug: "um-computador-dentro-do-java",
    date: "2026",
    title: { pt: "Um Computador Dentro do Java", en: "A Computer Inside Java" },
    summary: {
      pt: "Como um computador funciona, com um de verdade ligado dentro dos slides. A plateia muda bytes, congela a CPU e trava a máquina, até descobrir que ela é Java, em WebAssembly.",
      en: "How a computer works, with a real one running inside the slides. The audience changes bytes, freezes the CPU and crashes the machine, until they find out it is Java, in WebAssembly.",
    },
    speakers: "Matheus Oliveira",
  },
  {
    slug: "seu-agente-sem-entregar-as-chaves",
    date: "2026",
    title: {
      pt: "Seu Agente de IA em Java, sem Entregar as Chaves de Casa",
      en: "Your Own AI Agent in Java, Without Handing Over the House Keys",
    },
    summary: {
      pt: "Como construir um agente pessoal com Quarkus LangChain4j: memória, ferramentas e aprovações, no código do Qlawkus, e o que aconteceu quando escondi uma ordem numa página.",
      en: "How to build a personal agent with Quarkus LangChain4j: memory, tools and approvals, in the code of Qlawkus, and what happened when I hid an order in a page.",
    },
    speakers: "Matheus Oliveira",
  },
  {
    slug: "testes-verdes-endpoint-aberto",
    date: "2026",
    title: {
      pt: "Testes verdes, endpoint aberto: descubra o que os seus testes não protegem",
      en: "Green Tests, Open Endpoint: Find Out What Your Tests Do Not Protect",
    },
    summary: {
      pt: "Apague um @RolesAllowed e veja os testes continuarem verdes. Com mutation testing no Quarkus, você sai sabendo achar as regras que ninguém testa e escrever o teste que falta.",
      en: "Delete a @RolesAllowed and watch the tests stay green. With mutation testing on Quarkus, you leave knowing how to find the rules that nobody tests and write the missing test.",
    },
    speakers: "Matheus Oliveira",
  },
  {
    slug: "um-legado-um-agente",
    date: "2026",
    title: { pt: "Um Legado, um Agente, uma Prova", en: "One Legacy App, One Agent, One Proof" },
    summary: {
      pt: "Introdução ao IBM Bob. Uma migração ao vivo de Java 8 e Java EE 8 para Java 25 e Jakarta EE 11, quebrada em cards verificados por script, mostrando o que o Bob faz e como usá-lo.",
      en: "An introduction to IBM Bob. A live migration from Java 8 and Java EE 8 to Java 25 and Jakarta EE 11, split into script-checked cards, showing what Bob does and how to use it.",
    },
    speakers: "Matheus Oliveira",
  },
  {
    slug: "de-ze-ninguem-a-referencia",
    date: "2026",
    title: { pt: "De Zé-Ninguém a Referência", en: "From Nobody to Go-To" },
    summary: {
      pt: "Por que você deveria contribuir para o open source. De uma menção ao pt.quarkus.io num encontro ao palco, passando por reviews e pessoas.",
      en: "Why you should contribute to open source. From a mention of pt.quarkus.io at a meetup to the stage, through reviews and people.",
    },
    speakers: "Matheus Oliveira",
  },
  {
    slug: "o-poder-do-foco",
    date: "2026",
    title: { pt: "O Poder do Foco", en: "The Power of Focus" },
    summary: {
      pt: "Crescendo através de open source e comunidade. Como código, comunidade e presença em eventos viram carreira.",
      en: "Growing through open source and community. How code, community and event presence turn into a career.",
    },
    speakers: "Matheus Oliveira · Luiz Real",
  },
  {
    slug: "demo",
    date: "Template",
    title: { pt: "Deck de exemplo", en: "Sample deck" },
    summary: {
      pt: "Estrutura mínima para começar uma talk nova. Copie esta pasta, renomeie e edite os slides.",
      en: "Minimal structure to start a new talk. Copy this folder, rename it and edit the slides.",
    },
    speakers: { pt: "Ponto de partida", en: "Starting point" },
    tag: "template",
  },
];

const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char],
  );

const pick = (value, lang) => (typeof value === "string" ? value : value[lang]);

function renderTalks(lang) {
  const deckPath = (slug) => (lang === "en" ? `${slug}/en.html` : `${slug}/`);

  document.getElementById("talks").innerHTML = TALKS.map((talk) => {
    const slug = esc(talk.slug);
    const tag = talk.tag ? `<span class="tag">${esc(talk.tag)}</span>` : "";
    return `
      <div class="talk">
        <span class="date">${esc(talk.date)}</span>
        <span>
          <h2><a href="${esc(deckPath(talk.slug))}">${esc(pick(talk.title, lang))}</a>${tag}</h2>
          <p>${esc(pick(talk.summary, lang))}</p>
          <span class="who">${esc(pick(talk.speakers, lang))}</span>
        </span>
        <span class="langs">
          <a href="${slug}/">PT</a>
          <a href="${slug}/en.html">EN</a>
        </span>
      </div>`;
  }).join("");
}
