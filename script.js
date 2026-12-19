//////////////////////////////////////////////////////
// 🤖 ASSISTANT EMPLOI IA V2
//////////////////////////////////////////////////////

// 🔗 URL de ton Worker Cloudflare unique — regroupe désormais TOUTES les
// API : /api/jobs (offres), /api/apply (envoi de candidature), /api/cv et
// /api/letter (génération de documents). Laisse vide ("") tant qu'il n'est
// pas déployé — l'assistant utilisera alors les anciens circuits de secours.
// Une fois déployé, colle l'URL ici (SANS slash à la fin), ex :
// "https://assistant-emploi-worker.tonpseudo.workers.dev"

let URL_WORKER_API = "https://assistantemploi.memsou2009.workers.dev";

// Anciennes variables gardées pour compatibilité / secours si tu ne
// déploies pas encore le nouveau Worker unifié.
let URL_PROXY_EMPLOIGUINEE = "";
let URL_APPS_SCRIPT_EMAIL = "https://script.google.com/macros/s/AKfycbyefqdJ2iLSOt0rnK65C3lu6ZpHL3wxHD1dLfDQb5R4i1W9mA46uDfov1T7Kzo6h40B/exec";


// Base des offres (remplie ensuite par les offres Guinée statiques
// ci-dessous, puis par les offres réelles récupérées via l'API/Worker).
// ⚠️ Les anciennes offres d'essai/exemple ("Tech Guinée", "Africa Services",
// "Global Finance" avec contact factice exemple-recrutement.com) ont été
// retirées : ce n'étaient que des données de test.

let offres = [];


//////////////////////////////////////////////////////
// 🇬🇳 OFFRES GUINÉE / AFRIQUE
// Ces sites (JobGuinée, EmploiGuinée...) n'ont pas d'API publique.
// Les offres sont désormais récupérées en direct par le Worker (EmploiGuinée).
//////////////////////////////////////////////////////

let offresGuinee = [
    // Vide volontairement : les anciennes offres saisies à la main (13 juillet)
    // sont retirées. Les offres Guinée viennent maintenant du Worker (EmploiGuinée).
];

offres = offres.concat(offresGuinee);

// 🕑 Au chargement de la page, on recharge aussi les offres dynamiques
// trouvées lors de recherches précédentes (persistées dans localStorage),
// à condition qu'elles aient moins de 2 semaines. Ainsi, recharger la page
// n'efface pas les offres déjà trouvées — elles apparaissent directement
// dans "Anciennes offres" sans attendre une nouvelle recherche.
// 🧹 Offres d'essai retirées : elles restaient sauvegardées sur l'appareil
// (offresDynamiques, 14 jours) et réapparaissaient même après correction du Worker.
const ENTREPRISES_ESSAI_A_PURGER = ["Cabinet Fidusoft", "Guinée Tech Solutions", "Distri Guinée"];
function estOffreEssai(o){
    return ENTREPRISES_ESSAI_A_PURGER.includes(o.entreprise);
}
(function purgerOffresEssai(){
    try {
        let stock = JSON.parse(localStorage.getItem("offresDynamiques")) || [];
        let propre = stock.filter(o => !estOffreEssai(o));
        if(propre.length !== stock.length){
            localStorage.setItem("offresDynamiques", JSON.stringify(propre));
        }
    } catch(e) {}
})();

// 🧹 Nettoyage unique : anciennes offres enregistrées sans date limite
(function purgerOffresSansDate(){
    try {
        if(localStorage.getItem("purgeDates_v1")) return;
        localStorage.removeItem("offresDynamiques");
        localStorage.setItem("purgeDates_v1", "1");
    } catch(e) {}
})();

(function chargerOffresDynamiquesInitiales(){
    let precedentes = JSON.parse(localStorage.getItem("offresDynamiques")) || [];
    let encoreValides = precedentes.filter(offreEncoreValable);
    // "Nouvelles" = offres de la DERNIÈRE recherche : on garde ce statut au
    // rechargement ; la recherche suivante les reclasse en anciennes.
    offres = offres.concat(encoreValides.map(o => Object.assign({}, o, { nouvelle: o.nouvelle === true })));
})();

// 🔒 Offres ajoutées manuellement (zone admin, stockées localement sur
// cet appareil uniquement) — rechargées au démarrage comme les autres.
(function chargerOffresManuellesInitiales(){
    let manuelles = JSON.parse(localStorage.getItem("offresManuelles")) || [];
    offres = offres.concat(manuelles);
})();


// Etat temporaire pour le suivi des documents manquants
let offreEnCours = null;
let documentsManquants = [];


//////////////////////////////////////////////////////
// 📍 REPÉRAGE : indiquer à l'utilisateur où se rendre
//////////////////////////////////////////////////////

// Affiche un bandeau cliquable juste sous le message de l'assistant,
// et fait défiler automatiquement la page vers la section concernée.
function signalerSection(idSection, texte){

    let zone = document.getElementById("repere");

    if(zone){
        zone.innerHTML = `
        <div class="repere-section">
        👉 ${texte}
        <button onclick="allerA('${idSection}')">📍 Aller à cette section</button>
        </div>
        `;
    }

    allerA(idSection);

}

// Fait défiler la page en douceur vers une section donnée
function allerA(idSection){

    afficherOnglet(idSection);

}


// 🔔 Fenêtre de notification avec un bouton OK : dirige vers le résultat
// affiché dans l'onglet Assistant (ex. CV traduit depuis l'onglet Documents).
function proposerVoirDansAssistant(message){

    let ancien = document.getElementById("notifVoirAssistant");
    if(ancien) ancien.remove();

    if(!document.getElementById("styleNotifVoirAssistant")){
        let style = document.createElement("style");
        style.id = "styleNotifVoirAssistant";
        style.textContent = `
        #notifVoirAssistant{position:fixed;left:0;right:0;top:0;bottom:0;background:rgba(0,0,0,.45);z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px;}
        #notifVoirAssistant .notif-boite{background:#fff;color:#222;border-radius:14px;padding:20px;max-width:340px;width:100%;text-align:center;box-shadow:0 8px 30px rgba(0,0,0,.3);font-size:16px;line-height:1.4;}
        #notifVoirAssistant button{margin-top:16px;padding:10px 28px;font-size:16px;border:none;border-radius:10px;background:#1976d2;color:#fff;}
        `;
        document.head.appendChild(style);
    }

    let fenetre = document.createElement("div");
    fenetre.id = "notifVoirAssistant";
    fenetre.innerHTML = `
    <div class="notif-boite">
    <p>${message}</p>
    <button type="button" id="boutonOkVoirAssistant">OK</button>
    </div>
    `;
    document.body.appendChild(fenetre);

    document.getElementById("boutonOkVoirAssistant").onclick = function(){
        fenetre.remove();
        afficherOnglet("assistant");
        let cible = document.getElementById("contenuDocument");
        if(cible){
            cible.scrollIntoView({behavior:"smooth", block:"start"});
        }
    };

}


// ===========================================================
// 🗂️ NAVIGATION PAR ONGLETS
// ===========================================================
// Une seule section est visible à la fois (au lieu de tout empiler
// sur une seule page géante), pour réduire drastiquement le scroll.
// ===========================================================

const ONGLETS_VALIDES = [
    "assistant", "profilSection", "resultats",
    "documents", "candidatures", "notifications"
];

// ===========================================================
// 🔴 BADGES DE NOTIFICATION SUR LES ONGLETS
// ===========================================================
// Un chiffre s'affiche sur l'icône d'un onglet tant qu'un événement
// n'a pas été consulté (nouvelle offre, document généré, statut de
// candidature, notification). Le badge disparaît dès que l'onglet
// concerné est ouvert.
// ===========================================================

function lireBadges(){
    return JSON.parse(localStorage.getItem("badgesOnglets")) || {};
}

function incrementerBadge(idOnglet, n){

    n = n || 1;
    if(n <= 0) return;

    let badges = lireBadges();
    badges[idOnglet] = (badges[idOnglet] || 0) + n;

    localStorage.setItem("badgesOnglets", JSON.stringify(badges));
    majAffichageBadges();

}

function reinitialiserBadge(idOnglet){

    let badges = lireBadges();

    if(badges[idOnglet]){
        badges[idOnglet] = 0;
        localStorage.setItem("badgesOnglets", JSON.stringify(badges));
        majAffichageBadges();
    }

}

function majAffichageBadges(){

    let badges = lireBadges();

    document.querySelectorAll("#navOnglets button").forEach(bouton => {

        let id = bouton.dataset.onglet;
        let ancien = bouton.querySelector(".badge-onglet");
        if(ancien) ancien.remove();

        let n = badges[id] || 0;

        if(n > 0){
            bouton.insertAdjacentHTML(
                "beforeend",
                `<span class="badge-onglet">${n > 9 ? "9+" : n}</span>`
            );
        }

    });

}


function afficherOnglet(idSection){

    if(!ONGLETS_VALIDES.includes(idSection)) return;

    ONGLETS_VALIDES.forEach(id => {
        let section = document.getElementById(id);
        if(section){
            section.style.display = (id === idSection) ? "block" : "none";
        }
    });

    document.querySelectorAll("#navOnglets button").forEach(bouton => {
        bouton.classList.toggle("onglet-actif", bouton.dataset.onglet === idSection);
    });

    window.scrollTo({top:0, behavior:"instant"});

    reinitialiserBadge(idSection);

}

// Affiche l'onglet Assistant par défaut au chargement de la page, et
// restaure les badges en attente d'une session précédente.
document.addEventListener("DOMContentLoaded", () => {

    // 💡 Suggestions de métiers (du plus recherché au moins recherché) sur la barre de recherche
    try{
        let champ = document.querySelector('input[oninput*="filtrerRechercheOffres"]');
        if(champ && !document.getElementById("listeMetiersSuggeres")){
            let liste = document.createElement("datalist");
            liste.id = "listeMetiersSuggeres";
            liste.innerHTML = METIERS_POPULAIRES.map(m => `<option value="${m}">`).join("");
            document.body.appendChild(liste);
            champ.setAttribute("list", "listeMetiersSuggeres");
        }
    }catch(e){ console.warn("Suggestions de métiers indisponibles :", e); }
    afficherOnglet("assistant");
    majAffichageBadges();
});


// Fonction principale de l'assistant

function assistantIA(){


let profil =
JSON.parse(localStorage.getItem("profil"));



if(!profil){


demarrerCreationProfil();

return;


}



document.getElementById("messageAssistant").innerHTML =

"🤖 J'analyse votre profil et je recherche les meilleures opportunités...";


setTimeout(()=>{

rechercherOffresAPI();

},1000);



}
//////////////////////////////////////////////////////
// 👤 CREATION DU PROFIL
//////////////////////////////////////////////////////

function demarrerCreationProfilAssistant(){

    document.getElementById("messageAssistant").innerHTML =
    "👋 Bienvenue ! Créons votre profil professionnel.<br><br>Quel est votre nom ?";


    document.getElementById("actionsAssistant").innerHTML = `

    <input id="reponseIA" placeholder="Votre nom">

    <button onclick="enregistrerNom()">
    Continuer ➡️
    </button>

    `;

}



function enregistrerNom(){

    let nom =
    document.getElementById("reponseIA").value;


    if(nom===""){
        alert("Veuillez entrer votre nom.");
        return;
    }


    localStorage.setItem("nomTemp",nom);


    document.getElementById("messageAssistant").innerHTML =
    "Très bien "+nom+". Quel est votre email ?";


    document.getElementById("actionsAssistant").innerHTML = `

    <input id="reponseIA" type="email" placeholder="Exemple : nom@exemple.com">

    <button onclick="enregistrerEmail()">
    Continuer ➡️
    </button>

    `;

}



function enregistrerEmail(){

    let email =
    document.getElementById("reponseIA").value;


    if(email===""){
        alert("Veuillez entrer votre email.");
        return;
    }


    localStorage.setItem("emailTemp",email);


    document.getElementById("messageAssistant").innerHTML =
    "Parfait. Quel est votre numéro de contact (téléphone) ?";


    document.getElementById("actionsAssistant").innerHTML = `

    <input id="reponseIA" type="tel" placeholder="Exemple : +224 6XX XX XX XX">

    <button onclick="enregistrerContact()">
    Continuer ➡️
    </button>

    `;

}



function enregistrerContact(){

    let contact =
    document.getElementById("reponseIA").value;


    if(contact===""){
        alert("Veuillez entrer votre numéro de contact.");
        return;
    }


    localStorage.setItem("contactTemp",contact);


    document.getElementById("messageAssistant").innerHTML =
    "Quelle est votre ville ?";


    document.getElementById("actionsAssistant").innerHTML = `

    <input id="reponseIA" placeholder="Votre ville">

    <button onclick="enregistrerVille()">
    Continuer ➡️
    </button>

    `;

}



function enregistrerVille(){

    let ville =
    document.getElementById("reponseIA").value;


    if(ville===""){
        alert("Veuillez entrer votre ville.");
        return;
    }


    localStorage.setItem("villeTemp",ville);


    document.getElementById("messageAssistant").innerHTML =
    "Parfait. Quel métier recherchez-vous ?";


    document.getElementById("actionsAssistant").innerHTML = `

    <input id="reponseIA" placeholder="Exemple : Développeur Web">

    <button onclick="enregistrerMetier()">
    Continuer ➡️
    </button>

    `;

}
//////////////////////////////////////////////////////
// 👤 SUITE CREATION PROFIL
//////////////////////////////////////////////////////

function enregistrerMetier(){

    let metier =
    document.getElementById("reponseIA").value;


    if(metier===""){
        alert("Veuillez entrer un métier.");
        return;
    }


    localStorage.setItem("metierTemp",metier);


    document.getElementById("messageAssistant").innerHTML =
    "Quelles sont vos compétences ?";


    document.getElementById("actionsAssistant").innerHTML = `

    <input id="reponseIA" placeholder="Exemple : HTML, CSS, JavaScript">

    <button onclick="enregistrerCompetence()">
    Continuer ➡️
    </button>

    `;

}



function enregistrerCompetence(){

    let competence =
    document.getElementById("reponseIA").value;


    if(competence===""){
        alert("Veuillez entrer vos compétences.");
        return;
    }


    localStorage.setItem("competenceTemp",competence);


    document.getElementById("messageAssistant").innerHTML =
    "Quelle est votre formation ?";


    document.getElementById("actionsAssistant").innerHTML = `

    <input id="reponseIA" placeholder="Exemple : Licence informatique">

    <button onclick="enregistrerFormation()">
    Continuer ➡️
    </button>

    `;

}



function enregistrerFormation(){

    let formation =
    document.getElementById("reponseIA").value;


    if(formation===""){
        alert("Veuillez entrer votre formation.");
        return;
    }


    localStorage.setItem("formationTemp",formation);

    demanderNiveauEtudes();

}

function demanderNiveauEtudes(){

    document.getElementById("messageAssistant").innerHTML =
    "Quel est votre niveau d'études ?<br><small>Aucune offre exigeant un diplôme supérieur au vôtre ne sera affichée.</small>";

    document.getElementById("actionsAssistant").innerHTML = `

    <button onclick="enregistrerNiveauEtudes(1)">Aucun diplôme / niveau primaire</button>

    <button onclick="enregistrerNiveauEtudes(2)">Collège (BEPC)</button>

    <button onclick="enregistrerNiveauEtudes(3)">Lycée (Baccalauréat)</button>

    <button onclick="enregistrerNiveauEtudes(4)">Bac+2 (BTS, DUT)</button>

    <button onclick="enregistrerNiveauEtudes(5)">Bac+3 (Licence)</button>

    <button onclick="enregistrerNiveauEtudes(6)">Bac+5 (Master, Ingénieur)</button>

    <button onclick="enregistrerNiveauEtudes(7)">Doctorat</button>

    <button onclick="enregistrerNiveauEtudes(8)">Formation professionnelle ou technique</button>

    `;

}

function enregistrerNiveauEtudes(niveau){

    localStorage.setItem("niveauTemp", String(niveau));
    demanderPays();

}

function demanderPays(){

    document.getElementById("messageAssistant").innerHTML = "Dans quel pays résidez-vous ?";

    document.getElementById("actionsAssistant").innerHTML = `
    <input id="reponseIA" value="Guinée" placeholder="Exemple : Guinée">
    <button onclick="enregistrerPays()">Continuer ➡️</button>
    `;

}

function enregistrerPays(){

    let pays = (document.getElementById("reponseIA").value || "").trim() || "Guinée";
    localStorage.setItem("paysTemp", pays);
    demanderPreferenceTravail();

}

function demanderPreferenceTravail(){

    document.getElementById("messageAssistant").innerHTML = "Quel mode de travail préférez-vous ?";

    document.getElementById("actionsAssistant").innerHTML = `
    <button onclick="enregistrerPreferenceTravail('presentiel')">🏢 Présentiel</button>
    <button onclick="enregistrerPreferenceTravail('distance')">🌍 À distance</button>
    <button onclick="enregistrerPreferenceTravail('hybride')">🔀 Hybride</button>
    <button onclick="enregistrerPreferenceTravail('')">Peu importe</button>
    `;

}

function enregistrerPreferenceTravail(preference){

    localStorage.setItem("preferenceTemp", preference);
    poserQuestionExperience();

}

function poserQuestionExperience(){



    document.getElementById("messageAssistant").innerHTML =
    "Avez-vous une expérience professionnelle ?";


    document.getElementById("actionsAssistant").innerHTML = `

    <button onclick="avecExperienceIA()">
    ✅ Oui
    </button>

    <button onclick="sansExperienceIA()">
    ❌ Non
    </button>

    `;

}
//////////////////////////////////////////////////////
// 👤 FIN CREATION PROFIL
//////////////////////////////////////////////////////

function avecExperienceIA(){

    document.getElementById("messageAssistant").innerHTML =
    "Décrivez votre expérience professionnelle.";


    document.getElementById("actionsAssistant").innerHTML = `

    <textarea id="reponseIA" placeholder="Exemple : Stage développeur web pendant 6 mois"></textarea>

    <button onclick="enregistrerExperienceIA()">
Continuer ➡️
    </button>

    `;

}



function sansExperienceIA(){

    localStorage.setItem(
        "experienceTemp",
        "Aucune expérience professionnelle"
    );


    demanderLangues();

}



function terminerProfilIA(){


let profil = {

nom: localStorage.getItem("nomTemp"),

email: localStorage.getItem("emailTemp"),

contact: localStorage.getItem("contactTemp"),

ville: localStorage.getItem("villeTemp"),

metier: localStorage.getItem("metierTemp"),

competence: localStorage.getItem("competenceTemp"),

formation: localStorage.getItem("formationTemp"),

niveau: Number(localStorage.getItem("niveauTemp")) || null,

niveauV: 3,

pays: localStorage.getItem("paysTemp") || "Guinée",

preference: localStorage.getItem("preferenceTemp") || "",

experience:
localStorage.getItem("experienceTemp") || 
document.getElementById("reponseIA")?.value || 
"Aucune expérience",
langues: localStorage.getItem("languesTemp"),

loisirs: localStorage.getItem("loisirsTemp"),

photo: localStorage.getItem("photoTemp") || null,

photoConsent: localStorage.getItem("photoConsentTemp") === "true"

};



localStorage.setItem(
"profil",
JSON.stringify(profil)
);

localStorage.removeItem("photoTemp");
localStorage.removeItem("photoConsentTemp");




document.getElementById("messageAssistant").innerHTML =

"🎉 Votre profil professionnel est terminé.<br><br>🤖 Je vais maintenant analyser les opportunités adaptées à votre profil.";



document.getElementById("actionsAssistant").innerHTML =

"🤖 Recherche des opportunités adaptées...";


setTimeout(()=>{

    rechercherOffresAPI();

},1500);



afficherProfilIA();

afficherRechercheExterne();


ajouterNotificationUnique(
    "✅ Votre profil professionnel a été créé.",
    "profilSection"
);


signalerSection(
    "profilSection",
    "Votre profil est prêt, rendez-vous dans la section 👤 Mon profil pour le consulter."
);


}
//////////////////////////////////////////////////////
// 👤 AFFICHER LE PROFIL
//////////////////////////////////////////////////////

// Lit un fichier image sélectionné par l'utilisateur, le recadre en carré
// et le redimensionne (300x300 max) avant de le convertir en base64.
// Évite de saturer le localStorage avec des photos de plusieurs Mo.
function redimensionnerPhoto(file){
    return new Promise((resolve, reject) => {
        let lecteur = new FileReader();

        lecteur.onload = function(evenement){
            let img = new Image();

            img.onload = function(){
                let taille = 300;
                let canvas = document.createElement("canvas");
                canvas.width = taille;
                canvas.height = taille;
                let ctx = canvas.getContext("2d");

                let cotéMin = Math.min(img.width, img.height);
                let sx = (img.width - cotéMin) / 2;
                let sy = (img.height - cotéMin) / 2;

                ctx.drawImage(img, sx, sy, cotéMin, cotéMin, 0, 0, taille, taille);

                resolve(canvas.toDataURL("image/jpeg", 0.8));
            };

            img.onerror = () => reject(new Error("Image invalide"));

            img.src = evenement.target.result;
        };

        lecteur.onerror = () => reject(new Error("Lecture du fichier échouée"));

        lecteur.readAsDataURL(file);
    });
}

function afficherProfilIA(){

    let profil =
    JSON.parse(localStorage.getItem("profil"));

    let zone = document.getElementById("profil");

    if(!profil){
        zone.innerHTML = "Aucun profil créé.";
        return;
    }

    zone.innerHTML = `
        ${profil.photo ? `<img src="${profil.photo}" style="width:100px;height:100px;border-radius:50%;object-fit:cover;display:block;margin-bottom:10px;">` : ""}
        <p><b>👤 ${profil.nom}</b></p>
        <p>📧 ${profil.email || "Non renseigné"}</p>
        <p>📞 ${profil.contact || "Non renseigné"}</p>
        <p>📍 ${profil.ville}</p>
        <p>💼 ${profil.metier}</p>
        ${profil.resume ? `<p>${echapperHTMLTraduction(profil.resume)}</p>` : ""}
        <p>🛠 ${profil.competence}</p>
        ${htmlFormationsProfil(profil)}
        ${libelleNiveauProfil(profil) ? `<p>📚 Niveau : ${libelleNiveauProfil(profil)}</p>` : ""}
        ${profil.pays ? `<p>🌍 Pays : ${profil.pays}</p>` : ""}
        ${profil.preference ? `<p>🧭 Préférence : ${{ distance: "À distance", presentiel: "Présentiel", hybride: "Hybride" }[profil.preference] || ""}</p>` : ""}
        ${htmlExperiencesProfil(profil)}
        <p>🌍 ${profil.langues}</p>
        <p>🎯 ${profil.loisirs}</p>
        <button onclick="modifierProfil()">✏️ Modifier mon profil</button>
    `;

}

// Formulaire d'édition en une seule fois (plus rapide que de reprendre
// tout l'assistant question par question) — tous les champs déjà remplis
// avec les valeurs actuelles.
function modifierProfil(){

    alert("✏️ Le formulaire de modification du profil s'affiche dans l'onglet « Assistant ». Appuyez sur OK pour y aller.");

    modifierProfilFormulaire();

    afficherOnglet("assistant");

}

// Efface complètement le profil et les offres accumulées en mémoire,
// puis recharge la page pour repartir d'un état propre (équivalent à
// remettre le compteur à zéro).
function effacerProfilIA(){

    if(!confirm("Effacer votre profil et recommencer à zéro ?")) return;

    localStorage.removeItem("profil");
    localStorage.removeItem("nomTemp");
    localStorage.removeItem("emailTemp");
    localStorage.removeItem("villeTemp");
    localStorage.removeItem("metierTemp");
    localStorage.removeItem("competenceTemp");
    localStorage.removeItem("formationTemp");
    localStorage.removeItem("niveauTemp");
    localStorage.removeItem("paysTemp");
    localStorage.removeItem("preferenceTemp");
    localStorage.removeItem("experienceTemp");
    localStorage.removeItem("languesTemp");
    localStorage.removeItem("loisirsTemp");
    localStorage.removeItem("photoTemp");
    localStorage.removeItem("photoConsentTemp");

    location.reload();

}
//////////////////////////////////////////////////////
// 🌐 RECHERCHE D'OFFRES RÉELLES VIA DES API GRATUITES
// (Arbeitnow = Europe/remote, RemoteOK = international/remote)
//////////////////////////////////////////////////////

// Détecte une adresse email dans un texte (description d'offre, etc.)
// Si trouvée, la candidature doit être envoyée par email plutôt que
// redirigée vers le site de l'offre.
function detecterModeEnvoi(texte, urlParDefaut){

    if(texte){
        let regexEmail = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
        let trouve = texte.match(regexEmail);

        if(trouve){
            return { mode: "email", contact: trouve[0] };
        }
    }

    return { mode: "site", contact: urlParDefaut };
}

// Construit l'URL à appeler pour une source donnée : si le Worker proxy
// (URL_PROXY_EMPLOIGUINEE) est configuré, on passe par lui avec ?source=xxx
// (aucun blocage CORS possible, l'appel est fait serveur-à-serveur côté
// Worker). Sinon, on retombe sur l'appel direct à l'API (avec repli via
// proxy CORS public géré par fetchAvecSecoursCORS).
function urlPourSource(nomSource, urlDirecte){

    if(URL_PROXY_EMPLOIGUINEE){
        let separateur = URL_PROXY_EMPLOIGUINEE.includes("?") ? "&" : "?";
        return URL_PROXY_EMPLOIGUINEE + separateur + "source=" + nomSource;
    }

    return urlDirecte;

}

// Essaie un fetch direct ; si ça échoue (souvent un blocage CORS de l'API
// depuis un navigateur mobile ou un hébergement statique), retente via un
// proxy CORS public gratuit avant d'abandonner.
async function fetchAvecSecoursCORS(url){

    try {

        let reponse = await fetch(url);

        if(!reponse.ok){
            throw new Error("HTTP " + reponse.status);
        }

        return await reponse.json();

    } catch(erreurDirecte){

        try {

            let reponseProxy = await fetch(
                "https://api.allorigins.win/raw?url=" + encodeURIComponent(url)
            );

            if(!reponseProxy.ok){
                throw new Error("HTTP " + reponseProxy.status + " (via proxy)");
            }

            return await reponseProxy.json();

        } catch(erreurProxy){

            throw new Error(
                "Direct: " + erreurDirecte.message + " | Proxy: " + erreurProxy.message
            );

        }

    }

}

// 🌐 Point d'entrée unique : si le Worker unifié est configuré, on ne fait
// plus qu'UN SEUL appel réseau (/api/jobs), qui remplace les 4 appels
// séparés d'avant. Sinon, on retombe sur l'ancien circuit (secours).
async function rechercherOffresAPI(){

    let profil = JSON.parse(localStorage.getItem("profil"));

    if(!profil){
        demarrerCreationProfil();
        return;
    }

    if(URL_WORKER_API){
        return rechercherOffresViaWorker(profil);
    }

    return rechercherOffresAPI_legacy(profil);
}

async function rechercherOffresViaWorker(profil){

    document.getElementById("messageAssistant").innerHTML =
    "🌐 Recherche d'offres réelles en cours (via le Worker unifié)...";

    let resultatsBruts = [];
    let ligneDiagnostic = "";
    let echecWorker = false;
    let causeWorker = "";

    // ⚡ Copie locale des offres : le cache du Worker ne fonctionne pas sur
    // workers.dev, donc on garde la dernière réponse dans le téléphone.
    // - moins de 15 min : affichage immédiat, sans attendre le Worker
    // - si le Worker échoue ou ne répond pas : on réutilise la copie (24 h max)
    const CLE_COPIE_OFFRES = "copieOffresWorker";
    let copieLocale = null;
    try { copieLocale = JSON.parse(localStorage.getItem(CLE_COPIE_OFFRES)); } catch(e){}

    if(copieLocale && copieLocale.jobs && copieLocale.jobs.length && (Date.now() - copieLocale.le) < 15 * 60 * 1000){
        assistantDit("⚡ Je vous montre les offres de votre dernière recherche (il y a " + Math.max(1, Math.round((Date.now() - copieLocale.le) / 60000)) + " min) pour aller plus vite. Une nouvelle recherche en ligne ne se refait qu'après 15 minutes.", { sansAlerte: true });
        genererResultatsRecherche(
            copieLocale.jobs,
            (copieLocale.diag || "") + "<br>⚡ Résultats gardés dans le téléphone (il y a " +
            Math.max(1, Math.round((Date.now() - copieLocale.le) / 60000)) + " min)",
            profil
        );
        return;
    }

    try {

        let reponse = await fetch(URL_WORKER_API + "/api/jobs?t=" + Date.now(), { cache: "no-store", signal: AbortSignal.timeout(20000) });

        if(!reponse.ok){
            throw new Error("HTTP " + reponse.status);
        }

        let data = await reponse.json();
        resultatsBruts = data.jobs || [];
        dernierDiagnosticSources = data.diagnostic || [];

        console.log("[Worker] Offres reçues brutes :", resultatsBruts.length, data);

        ligneDiagnostic = (data.diagnostic || []).map(d =>
            d.erreur ?
            `${d.source} : ❌ échec (${d.erreur})` :
            `${d.source} : ✅ ${d.compte} offre(s)` + (d.note ? ` ⚠️ ${d.note}` : "")
        ).join("<br>");

        if(resultatsBruts.length > 0){
            try {
                localStorage.setItem(CLE_COPIE_OFFRES, JSON.stringify({ le: Date.now(), jobs: resultatsBruts, diag: ligneDiagnostic }));
            } catch(e){ /* stockage plein : on ignore */ }
        }

    } catch(erreur){

        console.error("Erreur Worker /api/jobs :", erreur);
        echecWorker = true;
        causeWorker = expliquerErreurReseau(erreur);
        journaliser("recherche d'offres", false, "Serveur : " + causeWorker);

        ligneDiagnostic = `Worker unifié : ❌ échec (${erreur.message}) — repli sur le circuit direct`;

    }

    // 🔁 Repli automatique : si le Worker n'a rien renvoyé (en panne, mal
    // déployé, réponse vide...), on ne reste PAS bloqué sur les offres
    // statiques : on relance immédiatement l'ancien circuit multi-sources
    // (Arbeitnow, RemoteOK, Jobicy, EmploiGuinée) en appel direct.
    // Avant l'ancien circuit (lent), on essaie la copie locale de moins de 24 h
    if((echecWorker || resultatsBruts.length === 0) && copieLocale && copieLocale.jobs && copieLocale.jobs.length && (Date.now() - copieLocale.le) < 24 * 3600 * 1000){
        assistantDit("⚠️ " + (echecWorker ? "Le serveur n'a pas répondu : " + causeWorker : "Le serveur n'a trouvé aucune offre pour le moment") + ". Je vous montre donc les offres de votre dernière recherche (il y a " + Math.max(1, Math.round((Date.now() - copieLocale.le) / 60000)) + " min). Relancez la recherche un peu plus tard.");
        genererResultatsRecherche(
            copieLocale.jobs,
            ligneDiagnostic + "<br>⚡ Worker lent ou indisponible : copie gardée dans le téléphone (il y a " +
            Math.max(1, Math.round((Date.now() - copieLocale.le) / 60000)) + " min)",
            profil
        );
        return;
    }

    if(echecWorker || resultatsBruts.length === 0){

        console.warn("[Worker] Aucune offre exploitable, repli sur rechercherOffresAPI_legacy()");
        assistantDit("⚠️ " + (echecWorker
            ? "Mon serveur n'a pas répondu : " + causeWorker + "."
            : "Mon serveur a répondu mais sans aucune offre" + (convSourcesEnEchec() ? " : " + convSourcesEnEchec() : "") + ".") +
            " J'essaie maintenant l'ancien circuit, plus lent : patientez un peu.");

        document.getElementById("messageAssistant").innerHTML =
        "⚠️ Le Worker n'a renvoyé aucune offre. Nouvelle tentative via le circuit direct...";

        return rechercherOffresAPI_legacy(profil, ligneDiagnostic);

    }

    genererResultatsRecherche(resultatsBruts, ligneDiagnostic, profil);

}

// Reprend la logique de filtrage/fusion qui existait déjà, désormais
// partagée entre le circuit Worker et le circuit de secours.
// Durée de validité d'une offre dynamique (récupérée via API) avant
// archivage automatique.
// 🎓 Détecte le niveau de diplôme demandé dans un texte d'offre.
// 0 = non précisé, 1 = aucun diplôme / primaire, 2 = BEPC, 3 = Bac,
// 4 = Bac+2 (BTS, DUT), 5 = Bac+3 (Licence), 6 = Bac+4/5 (Master, Ingénieur),
// 7 = Doctorat. Si plusieurs niveaux sont cités (« BTS ou Licence »), on
// retient le plus bas (l'employeur accepte explicitement le plus bas). Le niveau
// n'est JAMAIS relevé ni abaissé à cause de l'expérience professionnelle.
function detecterNiveauDiplome(texte, plusHaut) {
  const t = (texte || "").replace(/<[^>]*>/g, " ").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'");
  if (!t.trim()) return 0;
  const niveaux = [];
  if (/\b(ph\.?d\b|doctorat|doctorate|bac\s*\+\s*8)/.test(t)) niveaux.push(7);
  if (/\b(master'?s?\s+(degree|of|en|in)\b|masters?\s+degree|master\s+[12]\b|\bmaster\b|m\.?sc\b|mba\b|bac\s*\+\s*[4-7]|diplome d'ingenieur|ingenieur d'etat|grande ecole)/.test(t)) niveaux.push(6);
  if (/\b(bachelor|b\.?sc\b|bac\s*\+\s*3\b)/.test(t)
      || /(?<!driving )(?<!driver's )\blicence\b(?!\s+(de conduire|professionnelle de transport))/.test(t)) niveaux.push(5);
  if (/\b(bts\b|dut\b|dts\b|deug\b|bac\s*\+\s*2\b|associate'?s?\s+degree|technicien\s+specialise|diplome de technicien|higher national diploma|hnd\b)/.test(t)) niveaux.push(4);
  if (/\b(baccalaureat|high school|ged\b|secondary school|niveau bac\b)/.test(t) || /\bbac\b(?!\s*\+)/.test(t)) niveaux.push(3);
  if (/\b(bepc|brevet des colleges|middle school)/.test(t)) niveaux.push(2);
  if (/\b(sans diplome|aucun diplome|no degree|no diploma|no formal education|niveau primaire|primary school|certificat d'etudes primaires)/.test(t)) niveaux.push(1);
  // Formule générique (« degree required ») : seulement si aucun diplôme précis n'est cité.
  if (!niveaux.length && /\b(degree\s+(in|required|is required)|university degree|college degree|diplome universitaire|undergraduate)/.test(t)) niveaux.push(5);
  if (!niveaux.length) return 0;
  return plusHaut ? Math.max(...niveaux) : Math.min(...niveaux);
}

// 🌱 Offre ouverte aux débutants / sans diplôme / avec formation sur place.
function detecterAccessible(texte) {
  const t = (texte || "").replace(/<[^>]*>/g, " ").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'");
  return /(sans diplome|aucun diplome|no degree|no diploma|diplome non requis|no experience|sans experience|aucune experience|experience non requise|debutants? (?:acceptes?|bienvenus?)|beginners? welcome|entry[- ]level|stagiaire|\bstage\b|internship|\bintern\b|apprenti|apprentice|formation (?:assuree|sur le terrain|en interne|fournie)|on[- ]the[- ]job training|training (?:provided|will be provided)|we will train|will train)/.test(t);
}

// 🚫 Offre suspecte : frais d'inscription, de candidature, de recrutement,
// paiement pour postuler ou achat obligatoire d'une formation.
function detecterFrais(texte) {
  const t = (texte || "").replace(/<[^>]*>/g, " ").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'");
  return /(frais d'inscription|frais de dossier|frais de recrutement|frais de candidature|frais de formation|payer pour (?:postuler|candidater)|paiement (?:obligatoire|requis|prealable)|registration fee|application fee|recruitment fee|training fee|pay (?:a |an )?(?:small )?(?:fee|deposit)|deposit required|achat (?:obligatoire )?(?:d'une|de la|du) (?:formation|kit)|(?:purchase|buy) (?:a |the )?(?:training|course|starter kit)|western union|moneygram|send (?:us )?(?:money|a payment))/.test(t);
}

// 💼 Expérience demandée (si l'annonce la précise).
function extraireExperience(texte) {
  const t = (texte || "").replace(/<[^>]*>/g, " ").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'");
  const m = t.match(/(\d{1,2})\s*\+?\s*(?:ans?|years?)\s*(?:d'|de |of )?\s*(?:experience|exp\b)/);
  if (m) return m[1] + " an(s)";
  if (/(sans experience|aucune experience|experience non requise|no experience|debutants? (?:acceptes?|bienvenus?))/.test(t)) return "Débutant accepté";
  return "";
}

const NIVEAUX_ETUDES = {
  1: "Aucun diplôme / niveau primaire",
  2: "Collège (BEPC)",
  3: "Lycée (Baccalauréat)",
  4: "Bac+2 (BTS, DUT)",
  5: "Bac+3 (Licence)",
  6: "Bac+5 (Master, Ingénieur)",
  7: "Doctorat",
  8: "Formation professionnelle ou technique"
};

// Niveau choisi par l'utilisateur (0 = automatique), converti depuis les
// anciennes versions du profil si besoin.
function niveauChoisiProfil(profil){
  if(!profil) return 0;
  let choisi = Number(profil.niveau) || 0;
  if(profil.niveauV === 3) return (choisi >= 1 && choisi <= 8) ? choisi : 0;
  if(profil.niveauV === 2) return ({2:4, 3:5, 4:6})[choisi] || 0;
  return ({3:6})[choisi] || 0;
}

// Niveau utilisé pour comparer avec les offres (« formation professionnelle »
// est assimilée au niveau Bac). 0 = inconnu : aucun filtre possible.
function niveauEtudesProfil(profil){
  if(!profil) return 0;
  let choisi = niveauChoisiProfil(profil);
  if(choisi === 8) return 3;
  return choisi || detecterNiveauDiplome(profil.formation, true);
}

function libelleNiveauProfil(profil){
  let choisi = niveauChoisiProfil(profil);
  return NIVEAUX_ETUDES[choisi || detecterNiveauDiplome(profil && profil.formation, true)] || "";
}

function filtreNiveauActif(){
  return true; // règle absolue : jamais d'offre exigeant un diplôme supérieur
}

// Une offre est visible si son niveau est inconnu ou inférieur/égal au profil.
function texteCompletDiplomeOffre(offre){
  return [
    offre && offre.metier, offre && offre.niveauDiplome,
    offre && offre.diplome, offre && offre.education,
    offre && offre.description, offre && offre.resume,
    offre && offre.tags, offre && offre.exigences,
    offre && offre.requirements
  ].filter(Boolean).join(" ");
}

function niveauRequisOffre(offre){
  const valeur = offre && offre.niveauDiplome;
  const numerique = Number(valeur);
  if (Number.isFinite(numerique) && numerique >= 1 && numerique <= 7) return numerique;
  return detecterNiveauDiplome(texteCompletDiplomeOffre(offre), false);
}

function offreAccessible(offre, niveauProfil){
  const niveauOffre = niveauRequisOffre(offre);
  // Niveau non précisé : l'offre reste dans la rubrique « à vérifier ».
  // Niveau détecté : interdiction stricte si supérieur au profil.
  return !niveauOffre || niveauOffre <= niveauProfil;
}

// 🎚️ Niveau d'expérience (0 = inconnu, 1 = débutant, 2 = junior, 3 = confirmé, 4 = senior)
// Même dictionnaire que dans le Worker (index.js) : à compléter à la main.
const NIVEAUX_EXPERIENCE = {
  1: "Débutant / stagiaire",
  2: "Junior (0 à 2 ans)",
  3: "Confirmé (3 à 4 ans)",
  4: "Senior (5 ans et plus)"
};

const DICO_NIVEAU_EXPERIENCE = {
  4: ["senior", "sr", "lead", "principal", "head of", "director", "directeur", "directrice",
      "vp", "vice president", "chief", "architect", "architecte", "expert",
      "staff engineer", "staff developer", "staff software", "ingenieur senior"],
  3: ["manager", "mid level", "mid-level", "intermediate", "confirme", "experimente",
      "experienced", "chef de projet", "chef d'equipe", "responsable"],
  2: ["junior", "jr", "graduate", "entry level", "entry-level", "debutant", "jeune diplome"],
  1: ["stagiaire", "stage", "intern", "internship", "trainee", "apprenti", "apprentice", "alternance"]
};

const EXCLUSIONS_NIVEAU_EXPERIENCE = /lead(?:s|ing)?\s+(?:generation|gen)\b|lead\s+(?:qualification|nurturing)|stage\s+(?:lighting|crew)/g;

function nettoyerPourNiveau(texte){
  return String(texte || "").replace(/<[^>]*>/g, " ").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'");
}

function anneesVersNiveauExperience(annees){
  if(annees >= 5) return 4;
  if(annees >= 3) return 3;
  if(annees >= 1) return 2;
  return 1;
}

// Niveau lu dans le titre d'une offre (sert aux offres déjà enregistrées
// qui n'ont pas encore de niveau calculé par le Worker).
function detecterNiveauExperienceTitre(titre){
  let t = nettoyerPourNiveau(titre).replace(EXCLUSIONS_NIVEAU_EXPERIENCE, " ");
  let niveau = 0;
  for(let n of Object.keys(DICO_NIVEAU_EXPERIENCE)){
    for(let mot of DICO_NIVEAU_EXPERIENCE[n]){
      let motEchappe = mot.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if(new RegExp("(?<![a-z])" + motEchappe + "(?![a-z])").test(t)) niveau = Math.max(niveau, Number(n));
    }
  }
  return niveau;
}

// Niveau d'expérience du candidat : celui choisi dans le profil, sinon
// déduit des années citées dans le champ « Expérience » (3 = confirmé si
// aucune durée n'est écrite : les offres senior restent masquées).
function niveauExperienceProfil(profil){
  if(!profil) return 0;
  let choisi = Number(profil.niveauExp) || 0;
  if(choisi >= 1 && choisi <= 4) return choisi;
  let texte = nettoyerPourNiveau(profil.experience);
  let annees = 0;
  for(let m of texte.matchAll(/(\d{1,2})\s*\+?\s*(?:ans?|years?)/g)){
    annees = Math.max(annees, Number(m[1]));
  }
  return annees > 0 ? anneesVersNiveauExperience(annees) : 3;
}

function niveauExperienceOffre(offre){
  return Number(offre.niveauExperience) || detecterNiveauExperienceTitre(offre.metier);
}

// 🌍 Télétravail réellement ouvert depuis n'importe quel pays.
// Le simple mot « remote » ne suffit pas : « Remote — United States »
// reste réservé aux États-Unis. On exige une mention explicite mondiale.
function lieuOuvertAuMonde(lieu){
  let l = nettoyerPourNiveau(lieu).trim();
  if(!l) return false;
  return /^(?:fully remote|remote worldwide|worldwide remote|remote anywhere|anywhere(?: in the world)?|worldwide|world wide|global remote|work from anywhere|teletravail mondial|a distance partout dans le monde|remote - worldwide|remote \(worldwide\))$/.test(l)
    || /\b(worldwide|world wide|anywhere in the world|work from anywhere|global remote|remote worldwide|teletravail mondial)\b/.test(l);
}

function lieuCorrespondAuProfil(lieu, profil){
  let l = nettoyerPourNiveau(lieu);
  if(!l || !profil) return false;
  let mots = [nettoyerPourNiveau(profil.pays), nettoyerPourNiveau(profil.ville)].filter(Boolean);
  if(mots.some(m => m.indexOf("guinee") !== -1)) mots.push("guinea", "conakry", "coyah");
  return mots.some(m => l.indexOf(m) !== -1);
}

// Offre impossible à suivre depuis le pays du candidat : télétravail limité à
// un autre pays, ou annonce qui exige de résider / travailler ailleurs.
function offreAccessibleParPays(offre, profil){
  const lieu = String(offre && offre.lieu || "").trim();
  if(lieuCorrespondAuProfil(lieu, profil)) return true;
  if(offre && offre.restrictionLieu) return false;

  // Un poste localisé dans un autre pays n'est jamais proposé comme emploi
  // accessible en Guinée. Le télétravail n'est admis que si l'annonce indique
  // explicitement une ouverture mondiale, pas simplement « remote ».
  return !!(offre && offre.remote && lieuOuvertAuMonde(lieu));
}

// Règle absolue : jamais d'offre qui demande plus d'expérience que le profil
// (ex. « Senior ») ni qui est réservée à un autre pays.
function offreAccessibleProfil(offre, profil){
  if(offre.source === "Ajout manuel") return true;
  let niveauProfil = niveauExperienceProfil(profil);
  let niveauOffre = niveauExperienceOffre(offre);
  if(niveauProfil > 0 && niveauOffre > niveauProfil) return false;
  return offreAccessibleParPays(offre, profil);
}

function niveauProfilCourant(){
  try{ return niveauEtudesProfil(JSON.parse(localStorage.getItem("profil"))); }
  catch(e){ return 0; }
}

// 📂 Catégorie d'une offre selon son niveau d'études :
// A = diplôme exigé connu et compatible (résultats confirmés)
// B = diplôme non précisé → « Niveau d'études à vérifier » (jamais mélangé à A)
// C = diplôme non précisé mais offre ouverte aux débutants → « Opportunités accessibles »
function categorieOffre(offre, niveauProfil){
  if(offre.source === "Ajout manuel") return "A";
  if(!(niveauProfil > 0)) return "A";
  if(niveauRequisOffre(offre) > 0) return "A";
  return offre.accessible ? "C" : "B";
}

function echapperHtmlOffre(t){
  return String(t == null ? "" : t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
}

function garantirSectionOffres(id, titre, aide){
  if(document.getElementById(id)) return;
  let ancre = document.getElementById("offresNouvelles");
  if(ancre) ancre = ancre.closest("details.section-offres") || ancre;
  if(!ancre || !ancre.parentNode) return;
  let bloc = document.createElement("div");
  bloc.innerHTML = `<h2>${titre}</h2><p><small>${aide}</small></p><div id="${id}"></div>`;
  ancre.parentNode.insertBefore(bloc, ancre.nextSibling);
}

function afficherSectionsNiveau(){
  let np = niveauProfilCourant();
  garantirSectionOffres("offresAVerifier", "🔍 Niveau d'études à vérifier",
    "Ces offres ne précisent pas le diplôme exigé : lisez l'annonce avant de postuler.");
  rendreSectionRepliable("offresAVerifier", offres.filter(o => !o.nouvelle && categorieOffre(o, np) === "B"),
    (o) => construireCarteOffre(o), "Aucune offre à vérifier pour le moment.");
}

// ⏳ Validité d'une offre : si la date limite de dépôt a été retrouvée sur le
// site source, l'offre disparaît une fois cette date passée. Sinon, il n'y a
// AUCUNE expiration automatique (plus de délai de 14 jours).
function offreEncoreValable(o){
    if(estOffreEssai(o)) return false;
    if(o.dateLimite){
        let fin = new Date(o.dateLimite).getTime();
        if(!isNaN(fin)) return Date.now() < fin + 24 * 60 * 60 * 1000;
    }
    return true;
}

// 🔎 Termes du métier du profil, enrichis par la traduction anglaise obtenue
// lors de la recherche (rempli dans genererResultatsRecherche).
let TERMES_METIER_PROFIL = null;

// Une offre correspond au métier du profil si, dans son titre ou ses
// mots-clés, on retrouve le métier saisi, ses synonymes FR/EN, ou sa
// traduction. Fonctionne pour n'importe quel métier, pas seulement ceux du
// dictionnaire de synonymes.
function offreCorrespondAuMetier(offre, profil){

    let metier = (profil && profil.metier) || "";
    let t = textesOffre(offre);
    let groupes = analyserRequete(metier);

    if(groupes.length === 0) return true;

    // 1) Synonymes connus (un métier de plusieurs mots doit retrouver tous ses groupes)
    let trouveParSynonymes = groupes.length > 1
        ? groupes.every(g => pointsGroupe(t, g) >= 10)
        : pointsGroupe(t, groupes[0]) >= 10;
    if(trouveParSynonymes) return true;

    // 2) Le métier saisi et sa traduction anglaise
    let metierConnu = groupes.some(g => g.length > 1);
    let termes = [metier];
    if(TERMES_METIER_PROFIL && TERMES_METIER_PROFIL.metier === metier && TERMES_METIER_PROFIL.anglais){
        termes.push(TERMES_METIER_PROFIL.anglais);
    }
    // Seul le TITRE compte : les mots-clés / résumés d'offres citent trop de
    // mots sans rapport avec le poste (« back office » dans un poste d'ingénieur).
    let tout = t.titre;

    return termes.some(terme => {
        let n = normaliserTexte(terme).trim();
        if(!n) return false;
        if(contientMot(tout, n)) return true;
        // Métier connu du dictionnaire : expression complète seulement
        // (évite « Entry level data analyst » pour « Data entry clerk »)
        if(metierConnu) return false;
        let mots = n.split(/\s+/).filter(w => w.length > 2 && !MOTS_VIDES_RECHERCHE.has(w));
        if(mots.length === 0) return false;
        if(mots.length === 1) return variantesMot(mots[0]).some(v => contientMot(tout, v));
        let presents = mots.filter(w => variantesMot(w).some(v => contientMot(t.titre, v))).length;
        return presents >= Math.max(2, Math.ceil(mots.length * 2 / 3));
    });

}

// 🎯 Personnalisation stricte : ne garde dans la liste que les offres qui
// correspondent au profil (métier / formation / compétences) ET au niveau
// d'études. Les offres ajoutées à la main sont toujours conservées.
// Renvoie le nombre d'offres retirées.
function retenirOffresDuProfil(profil){

    let pertinents = new Set(analyserOffresLocal(profil, true).map(r => r.offre.id));
    let niveauProfil = niveauEtudesProfil(profil);
    let filtrerParNiveau = niveauProfil > 0 && filtreNiveauActif();
    let avant = offres.length;

    offres = offres.filter(o => {
        const texteOffre = [o.metier, o.entreprise, o.lieu, o.tags, o.resume, o.description].filter(Boolean).join(" ");
        if (o.frais === true || detecterFrais(texteOffre)) return false;
        if (o.source === "Ajout manuel") return true;
        // Recherche « monde » sans secteur : seul compte le niveau maximum choisi
        if(o.sansSecteur) return offreAccessibleProfil(o, profil) && offreAccessible(o, o.niveauMaxVoulu || 4);
        return (o.deep || pertinents.has(o.id)) &&
            offreAccessibleProfil(o, profil) &&
            (!filtrerParNiveau || offreAccessible(o, niveauProfil));
    });

    try{
        localStorage.setItem("offresDynamiques", JSON.stringify(offres.filter(o => o.dateAjout)));
    }catch(e){}

    return avant - offres.length;
}

async function genererResultatsRecherche(resultatsBruts, ligneDiagnostic, profil){

    console.log("[Pipeline] Étape 1 — offres brutes reçues :", resultatsBruts.length);

    if(resultatsBruts.length === 0){
        document.getElementById("messageAssistant").innerHTML =
        "⚠️ Impossible de récupérer des offres en ligne pour le moment.<br><br>📋 Détail par source :<br>" + ligneDiagnostic;
        return;
    }

    // 🇫🇷/🇬🇧 Le mot-clé du profil peut être en français ("développeur")
    // alors que les offres internationales sont en anglais ("developer").
    // Un petit dictionnaire couvre les métiers les plus courants, complété
    // par une vraie traduction FR→EN (via le Worker) pour couvrir aussi
    // les métiers qui n'y figurent pas.
    let equivalences = {
        "developpeur": ["developer", "dev", "engineer", "programmer"],
        "comptable": ["accountant", "accounting", "finance"],
        "commercial": ["sales", "business"],
        "assistant": ["assistant", "support", "admin"],
        "informatique": ["it", "software", "tech", "computer"],
        "marketing": ["marketing", "growth"],
        "design": ["designer", "design", "ui", "ux"],
        "ressources": ["hr", "recruiter", "recruitment"],
        "professeur": ["teacher", "tutor", "education"],
        "infirmier": ["nurse", "nursing", "health"],
        "chauffeur": ["driver", "delivery"],
        "cuisinier": ["cook", "chef", "kitchen"],
        "electricien": ["electrician", "electrical"],
        "juriste": ["lawyer", "legal", "paralegal"],
        "saisie": ["data entry", "typist", "clerk", "encoder"],
        "traducteur": ["translator", "translation"],
        "redacteur": ["writer", "content", "copywriter"]
    };

    function normaliser(texte){
        return (texte || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g,"");
    }

    function motsSignificatifs(texte){
        return normaliser(texte).split(" ").filter(m => m.length > 2);
    }

    let motsMetier = motsSignificatifs(profil.metier);
    let motsFormation = motsSignificatifs(profil.formation);

    // Élargit avec le petit dictionnaire connu...
    let motsElargisMetier = [...motsMetier];
    motsMetier.forEach(mot => {
        Object.keys(equivalences).forEach(cle => {
            if(mot.includes(cle) || cle.includes(mot)){
                motsElargisMetier.push(...equivalences[cle]);
            }
        });
    });

    // ...puis avec une vraie traduction anglaise du métier recherché, pour
    // couvrir les métiers absents du dictionnaire (ex: "boulanger",
    // "menuisier", "infographiste"...).
    if(profil.metier){
        let [metierEnglish] = await Promise.race([
            traduireTextes([profil.metier], "en", true),
            new Promise(ok => setTimeout(() => ok([null]), 2500))
        ]);
        TERMES_METIER_PROFIL = { metier: profil.metier, anglais: metierEnglish };
        if(metierEnglish){
            motsElargisMetier.push(...motsSignificatifs(metierEnglish));
        }
    }

    function filtrerParMots(motsRecherches){
        if(motsRecherches.length === 0) return resultatsBruts.filter(o => o.deep);
        return resultatsBruts.filter(o => {
            if(o.deep) return true; // déjà jugée pertinente par la recherche approfondie IA
            let texte = normaliser(o.metier + " " + (o.tags || ""));
            return motsRecherches.some(mot => texte.includes(mot));
        });
    }

    // 1️⃣ On cherche d'abord selon le métier recherché.
    let filtrees = filtrerParMots(motsElargisMetier);
    console.log("[Pipeline] Étape 2 — après filtrage métier (" + motsElargisMetier.join(",") + ") :", filtrees.length);

    // 2️⃣ Si trop peu de résultats, on élargit avec les mots de la
    // formation (ex : "Gestion des Ressources Humaines" peut faire
    // remonter des offres RH même si le métier recherché est formulé
    // différemment), en les ajoutant à la liste plutôt qu'en remplaçant.
    if(filtrees.length < 5 && motsFormation.length > 0){
        let filtreesFormation = filtrerParMots(motsFormation);
        let idsDejaTrouves = new Set(filtrees.map(o => o.metier + o.entreprise + o.source));
        filtreesFormation.forEach(o => {
            let cle = o.metier + o.entreprise + o.source;
            if(!idsDejaTrouves.has(cle)){
                filtrees.push(o);
                idsDejaTrouves.add(cle);
            }
        });
        console.log("[Pipeline] Étape 2b — après ajout formation (" + motsFormation.join(",") + ") :", filtrees.length);
    }

    // 3️⃣ Si vraiment rien ne correspond (aucune offre internationale dans
    // ce domaine précis en ce moment), on le dit clairement plutôt que
    // d'afficher des offres sans rapport comme si elles étaient pertinentes.
    let nbApresMetier = filtrees.length;
    let aucuneCorrespondance = filtrees.length === 0;
    if(aucuneCorrespondance){
        console.log("[Pipeline] Étape 2c — aucune offre internationale ne correspond au métier/formation en ce moment");
    }

    // 🎓 On masque les offres qui demandent un diplôme supérieur à celui du
    // profil (les offres sans niveau précisé restent visibles).
    filtrees = filtrees.filter(offreEncoreValable);
    const avantFiltreFrais = filtrees.length;
    filtrees = filtrees.filter(o => !detecterFrais(
        [o.metier, o.entreprise, o.lieu, o.tags, o.resume, o.description,
         o.exigences, o.requirements].filter(Boolean).join(" ")
    ));
    const nombreMasqueesFrais = avantFiltreFrais - filtrees.length;

    let niveauProfil = niveauEtudesProfil(profil);
    let filtrerParNiveau = niveauProfil > 0 && filtreNiveauActif();
    let nombreMasquees = 0;
    if(filtrerParNiveau){
        let avantFiltreNiveau = filtrees.length;
        filtrees = filtrees.filter(o => offreAccessible(o, o.sansSecteur ? (o.niveauMaxVoulu || 4) : niveauProfil));
        nombreMasquees = avantFiltreNiveau - filtrees.length;
        console.log("[Pipeline] Filtre niveau d'études (" + niveauProfil + ") — masquées :", nombreMasquees);
    }

    // 🎚️ Expérience demandée (senior...) et pays imposé : toujours appliqué,
    // même si le niveau d'études du profil est inconnu.
    let avantFiltreExperience = filtrees.length;
    filtrees = filtrees.filter(o => offreAccessibleProfil(o, profil));
    // Offres de la recherche « monde » : niveau maximum choisi, même si le profil n'a pas de niveau connu
    filtrees = filtrees.filter(o => !o.sansSecteur || offreAccessible(o, o.niveauMaxVoulu || 4));
    let nombreMasqueesExperience = avantFiltreExperience - filtrees.length;
    console.log("[Pipeline] Filtre expérience / pays — masquées :", nombreMasqueesExperience);

    // 🕑 On recharge les offres dynamiques (issues des API) trouvées lors
    // des recherches précédentes et persistées dans localStorage, pour ne
    // pas les perdre en rechargeant la page — puis on archive (retire)
    // automatiquement celles qui datent de plus de 2 semaines.
    let offresDynamiquesPrecedentes =
        JSON.parse(localStorage.getItem("offresDynamiques")) || [];

    let offresEncoreValides = offresDynamiquesPrecedentes.filter(offreEncoreValable);

    let nombreArchivees = offresDynamiquesPrecedentes.length - offresEncoreValides.length;

    // 🔁 Base propre : offres Guinée statiques (permanentes, ne s'archivent
    // jamais) + offres dynamiques encore valides, reclassées "anciennes".
    offres = JSON.parse(JSON.stringify(offresGuinee)).concat(
        offresEncoreValides
            .filter(o => o.sansSecteur ? offreAccessible(o, o.niveauMaxVoulu || 4) : (!filtrerParNiveau || offreAccessible(o, niveauProfil)))
            .filter(o => offreAccessibleProfil(o, profil))
            .map(o => Object.assign({}, o, { nouvelle:false }))
    );

    let idSuivant = Math.max(0, ...offres.map(o => o.id)) + 1;
    let nouvellesOffres = 0;
    let ignoreesDoublon = 0;

    // 🔑 Clé de déduplication robuste : on ne se fie plus seulement à
    // "contact", car deux offres différentes peuvent toutes les deux avoir
    // un contact vide/undefined et se faire éliminer à tort l'une l'autre.
    // On combine plusieurs champs, et on n'utilise "contact" comme critère
    // que s'il est réellement renseigné.
    function cleUnique(o){
        let base = (o.metier || "") + "|" + (o.entreprise || "") + "|" + (o.source || "");
        return o.contact ? base + "|" + o.contact : base;
    }

    let clesExistantes = new Set(offres.map(cleUnique));

    // ⚠️ Plus de plafond artificiel à 40 : chaque API (Arbeitnow, RemoteOK,
    // Jobicy) peut renvoyer jusqu'à 100 offres, donc jusqu'à ~300 au total.
    // On les ajoute TOUTES (après filtrage mot-clé et déduplication) plutôt
    // que d'en tronquer une partie arbitrairement.
    filtrees.forEach(o => {

        let cle = cleUnique(o);
        let dejaPresente = clesExistantes.has(cle);

        if(!dejaPresente){
            o.id = idSuivant;
            idSuivant++;
            o.dateAjout = new Date().toISOString();
            o.nouvelle = true;
            offres.push(o);
            clesExistantes.add(cle);
            nouvellesOffres++;
        } else {
            ignoreesDoublon++;
        }

    });

    // 🎯 Personnalisation stricte : on retire tout ce qui ne correspond pas au profil.
    let retirees = retenirOffresDuProfil(profil);
    nouvellesOffres = offres.filter(o => o.nouvelle && o.dateAjout).length;

    // 💾 On persiste toutes les offres dynamiques (nouvelles + anciennes
    // encore valides) pour la prochaine recherche. Les offres Guinée
    // statiques n'ont pas de "dateAjout" : elles ne sont donc jamais
    // incluses ici, ni jamais archivées.
    let offresDynamiquesAPersister = offres.filter(o => o.dateAjout);
    localStorage.setItem("offresDynamiques", JSON.stringify(offresDynamiquesAPersister));

    console.log(
        "[Pipeline] Étape 3 — nouvelles :", nouvellesOffres,
        "| anciennes encore valides :", offresEncoreValides.length,
        "| doublons ignorés :", ignoreesDoublon,
        "| archivées (> 2 semaines) :", nombreArchivees
    );

    document.getElementById("messageAssistant").innerHTML =
    (aucuneCorrespondance ?
        `⚠️ Aucune offre internationale ne correspond précisément à "${profil.metier || "votre recherche"}" pour le moment (les résultats ci-dessous sont les offres Guinée et celles déjà trouvées auparavant).<br>💡 Essayez de reformuler le métier dans votre profil (ex: un métier plus général) si vous voulez élargir la recherche.<br><br>`
        :
        `✅ ${nouvellesOffres} nouvelle(s) offre(s) réelle(s) récupérée(s) dans le monde entier` +
        (offresEncoreValides.length ? `, en plus des ${offresEncoreValides.length} offre(s) déjà trouvée(s) toujours valables.` : `.`) +
        `<br><br>`
    ) +
    `📋 Détail par source :<br>${ligneDiagnostic}<br><br>Analyse en cours...`;

    if(nouvellesOffres > 0){
        incrementerBadge("resultats", nouvellesOffres);
    }

    try{
        expliquerResultatRecherche({
            metier: profil.metier, brut: resultatsBruts.length, apresMetier: nbApresMetier,
            aucune: aucuneCorrespondance, frais: nombreMasqueesFrais, niveau: nombreMasquees,
            experience: nombreMasqueesExperience, nouvelles: nouvellesOffres, doublons: ignoreesDoublon
        });
    }catch(e){ console.warn("Explication impossible :", e); }

    analyserOffres();

    return { nouvelles: nouvellesOffres, doublons: ignoreesDoublon };
}

// 🔁 Ancien circuit multi-appels, gardé comme secours si le Worker unifié
// (URL_WORKER_API) n'est pas configuré.
async function rechercherOffresAPI_legacy(profil, diagnosticPrefixe){

    document.getElementById("messageAssistant").innerHTML =
    "🌐 Recherche d'offres réelles en cours, partout dans le monde (pas seulement en Guinée)...";

    let resultatsBruts = [];

    // Diagnostic visible : pour chaque source, on garde trace du nombre
    // d'offres récupérées ou de l'erreur rencontrée, affiché à l'utilisateur
    // à la fin (utile sur mobile, où la console développeur n'est pas
    // accessible facilement).
    let diagnosticSources = [];

    // --- Arbeitnow (pas de clé, CORS généralement activé) ---
    try {
        let data = await fetchAvecSecoursCORS(
            urlPourSource("arbeitnow", "https://www.arbeitnow.com/api/job-board-api")
        );
        let compteAvant = resultatsBruts.length;

        (data.data || []).forEach(job => {

            let { mode, contact } = detecterModeEnvoi(job.description, job.url);

            resultatsBruts.push({
                metier: job.title,
                entreprise: job.company_name,
                lieu: job.location || (job.remote ? "Télétravail" : "Non précisé"),
                mode: mode,
                contact: contact,
                documents: ["CV", "Lettre de motivation"],
                source: "Arbeitnow",
                tags: (job.tags || []).join(" ")
            });
        });

        diagnosticSources.push({ nom: "Arbeitnow", compte: resultatsBruts.length - compteAvant, erreur: null });

    } catch(erreur){
        console.error("Erreur API Arbeitnow :", erreur);
        diagnosticSources.push({ nom: "Arbeitnow", compte: 0, erreur: erreur.message });
    }

    // --- RemoteOK (pas de clé) ---
    try {
        let data2 = await fetchAvecSecoursCORS(
            urlPourSource("remoteok", "https://remoteok.com/api")
        );
        let compteAvant = resultatsBruts.length;

        data2.forEach(job => {
            // Le tout premier élément du tableau est une mention légale, pas une offre
            if(!job.id || !job.position) return;

            let urlOffre = job.url || ("https://remoteok.com/remote-jobs/" + job.id);
            let { mode, contact } = detecterModeEnvoi(job.description, urlOffre);

            resultatsBruts.push({
                metier: job.position,
                entreprise: job.company,
                lieu: job.location || "Télétravail",
                mode: mode,
                contact: contact,
                documents: ["CV", "Lettre de motivation"],
                source: "RemoteOK",
                tags: (job.tags || []).join(" ")
            });
        });

        diagnosticSources.push({ nom: "RemoteOK", compte: resultatsBruts.length - compteAvant, erreur: null });

    } catch(erreur){
        console.error("Erreur API RemoteOK :", erreur);
        diagnosticSources.push({ nom: "RemoteOK", compte: 0, erreur: erreur.message });
    }

    // --- Jobicy (pas de clé) : diversifie au-delà du remote/tech pur,
    // avec des offres de nombreux secteurs (marketing, santé, RH, design...)
    // et régions (USA, Europe, Amérique latine, etc.) ---
    try {
        let data4 = await fetchAvecSecoursCORS(
            urlPourSource("jobicy", "https://jobicy.com/api/v2/remote-jobs?count=50")
        );
        let compteAvant = resultatsBruts.length;

        (data4.jobs || []).forEach(job => {

            let { mode, contact } = detecterModeEnvoi(job.jobDescription, job.url);

            resultatsBruts.push({
                metier: job.jobTitle,
                entreprise: job.companyName,
                lieu: job.jobGeo || "Télétravail",
                mode: mode,
                contact: contact,
                documents: ["CV", "Lettre de motivation"],
                source: "Jobicy",
                tags: (job.jobIndustry || "") + " " + (job.jobExcerpt || "")
            });
        });

        diagnosticSources.push({ nom: "Jobicy", compte: resultatsBruts.length - compteAvant, erreur: null });

    } catch(erreur){
        console.error("Erreur API Jobicy :", erreur);
        diagnosticSources.push({ nom: "Jobicy", compte: 0, erreur: erreur.message });
    }

    // --- EmploiGuinée via ton Worker Cloudflare (si déployé) ---
    if(URL_PROXY_EMPLOIGUINEE){
        try {
            let res3 = await fetch(URL_PROXY_EMPLOIGUINEE);
            let data3 = await res3.json();

            (data3.jobs || []).forEach(job => {

                let { mode, contact } = detecterModeEnvoi(
                    job.description,
                    "https://www.emploiguinee.com/"
                );

                resultatsBruts.push({
                    metier: job.metier,
                    entreprise: job.entreprise,
                    lieu: job.lieu || "Guinée",
                    mode: mode,
                    contact: contact,
                    documents: ["CV", "Lettre de motivation"],
                    source: "EmploiGuinée (auto)",
                    tags: (job.description || "").toLowerCase()
                });
            });

        } catch(erreur){
            console.error("Erreur proxy EmploiGuinée :", erreur);
        }
    }

    // 📋 Ligne de diagnostic visible sur l'écran (pas seulement en console),
    // pour comprendre directement depuis le téléphone quelle(s) source(s)
    // ont échoué et pourquoi.
    let ligneDiagnostic = diagnosticSources.map(d =>
        d.erreur ?
        `${d.nom} : ❌ échec (${d.erreur})` :
        `${d.nom} : ✅ ${d.compte} offre(s)`
    ).join("<br>");

    if(diagnosticPrefixe){
        ligneDiagnostic = diagnosticPrefixe + "<br>" + ligneDiagnostic;
    }

    console.log("[Legacy] Offres brutes récupérées avant filtrage :", resultatsBruts.length);

    genererResultatsRecherche(resultatsBruts, ligneDiagnostic, profil);

}

//////////////////////////////////////////////////////
// 🤖 ANALYSE INTELLIGENTE DES OFFRES
//////////////////////////////////////////////////////

// L'algorithme de scoring/recommandation tourne désormais côté serveur
// (Worker Cloudflare, endpoint /api/score) plutôt que dans le navigateur.
// On garde une version locale de secours (analyserOffresLocal) au cas où
// le Worker serait injoignable, pour que l'app continue de fonctionner.
async function analyserOffres(){

let profil =
JSON.parse(localStorage.getItem("profil"));


if(!profil){
    alert("Aucun profil trouvé.");
    return;
}


// Le calcul local comprend les synonymes FR/EN (ex : « saisie de données »
// = « data entry »), ce que le Worker ne fait pas : il passe donc en premier.
let resultatsLocaux = analyserOffresLocal(profil);

if(resultatsLocaux.length > 0 || !URL_WORKER_API){
    return;
}

// Rien trouvé en local : on tente quand même le Worker en dernier recours.
try{

    let reponse = await fetch(URL_WORKER_API + "/api/score", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profil, offres })
    });

    if(!reponse.ok) throw new Error("HTTP " + reponse.status);

    let data = await reponse.json();

    afficherOffresRecommandees(data.resultats || []);
    afficherOffresRemote();
    afficherToutesLesOffres(data.resultats || []);

}catch(erreur){
    console.error("Échec /api/score :", erreur);
}

}


// 🔁 Version de secours calculée localement (utilisée seulement si
// URL_WORKER_API n'est pas configuré, ou si l'appel au Worker échoue).
function analyserOffresLocal(profil, sansAffichage){

function normaliser(texte){
    return (texte || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g,"");
}

// 🎯 Priorité explicite : le métier recherché compte le plus, la
// formation ensuite, et la ville en dernier (bonus, pas obligatoire —
// beaucoup d'offres internationales sont en télétravail et n'ont pas de
// ville guinéenne).
let motsMetier = normaliser(profil.metier).split(" ").filter(m => m.length > 3);
let motsFormation = normaliser(profil.formation).split(" ").filter(m => m.length > 3);
let motsCompetence = normaliser(profil.competence).split(" ").filter(m => m.length > 3);
let ville = normaliser(profil.ville);

let resultats = [];


for(let offre of offres){

if(offreIgnoree(offre)) continue;

let texteOffre = normaliserTexte(offre.metier + " " + (offre.tags || ""));
let texteLieu = normaliser(offre.lieu);

let score = 0;

// 1️⃣ Métier recherché — poids le plus fort (jusqu'à 60 pts)
let pointsMetier = 0;
for(let mot of motsMetier){
    if(variantesMot(mot).some(v => contientMot(texteOffre, v))) pointsMetier += 20;
}
// Expression complète du métier du profil (ex : « saisie de données » =
// « data entry ») comparée au titre de l'offre, avec synonymes FR/EN.
if(analyserRequete(profil.metier || "").some(g => pointsGroupe(textesOffre(offre), g) >= 10)){
    pointsMetier = Math.max(pointsMetier, 40);
}
score += Math.min(60, pointsMetier);

// Mots proches liés au métier (informatique/web -> développeur...)
if(motsMetier.some(m => "informatique".includes(m) || m.includes("informatique")) && texteOffre.includes("developpeur")){
    score += 15;
}
if(motsMetier.some(m => "web".includes(m) || m.includes("web")) && texteOffre.includes("developpeur")){
    score += 15;
}

// 2️⃣ Formation — poids intermédiaire (jusqu'à 25 pts)
let pointsFormation = 0;
for(let mot of motsFormation){
    if(variantesMot(mot).some(v => contientMot(texteOffre, v))) pointsFormation += 10;
}
score += Math.min(25, pointsFormation);

// 2bis️⃣ Compétences — petit bonus complémentaire (jusqu'à 15 pts)
let pointsCompetence = 0;
for(let mot of motsCompetence){
    if(variantesMot(mot).some(v => contientMot(texteOffre, v))) pointsCompetence += 5;
}
score += Math.min(15, pointsCompetence);

// 3️⃣ Ville — bonus le plus faible, seulement si le métier ou la
// formation a déjà obtenu des points (une offre à Conakry sans rapport
// avec le métier recherché ne doit pas remonter en premier).
if(ville && texteLieu.includes(ville) && (pointsMetier > 0 || pointsFormation > 0)){
    score += 10;
}

if(score > 100){
score = 100;
}


// 🌍 Petit bonus pour les offres en télétravail : elles permettent de
// travailler pour l'étranger depuis la Guinée, ce qui est l'un des
// objectifs principaux de l'assistant.
if(offre.remote && score > 0){
score = Math.min(100, score + 10);
}


// 🎯 Personnalisation stricte : l'offre doit correspondre au MÉTIER recherché
// (synonymes FR/EN, traduction anglaise, quel que soit le métier du profil)
// dans son TITRE. La
// formation ou une compétence seule ne suffit plus, sinon « Data analyst »,
// « Sales Development » ou les offres « entry level » remontaient à tort.
let correspondMetier = offreCorrespondAuMetier(offre, profil);

if(score > 0 && correspondMetier){

resultats.push({

offre:offre,
score:score

});

}


}


// Tri : les offres les mieux notées d'abord
resultats.sort((a,b) => b.score - a.score);

if(sansAffichage) return resultats;

afficherOffresRecommandees(resultats);

afficherOffresRemote();

afficherToutesLesOffres(resultats);


return resultats;

}



//////////////////////////////////////////////////////
// 🔒 ZONE ADMIN — AJOUT MANUEL D'OFFRES (Guinée ou autres)
//
// Stockage local uniquement (localStorage("offresManuelles")) : ces
// offres n'apparaissent que sur cet appareil, pas chez les autres
// utilisateurs de l'app.
//////////////////////////////////////////////////////

function toggleFormOffreManuelle(){

    let form = document.getElementById("formOffreManuelle");
    form.style.display = (form.style.display === "none") ? "block" : "none";

}

function ajouterOffreManuelle(){

    let metier = document.getElementById("offreManuelleMetier").value.trim();
    let entreprise = document.getElementById("offreManuelleEntreprise").value.trim();
    let lieu = document.getElementById("offreManuelleLieu").value.trim();
    let mode = document.getElementById("offreManuelleMode").value;
    let contact = document.getElementById("offreManuelleContact").value.trim();
    let tags = document.getElementById("offreManuelleTags").value.trim();
    let remote = document.getElementById("offreManuelleRemote").checked;

    if(!metier || !entreprise || !contact){
        alert("Merci de renseigner au moins le métier, l'entreprise et le contact (lien ou email).");
        return;
    }

    let offre = {
        id: Date.now(),
        metier: metier,
        entreprise: entreprise,
        lieu: lieu || "Guinée",
        mode: mode,
        contact: contact,
        documents: ["CV","Lettre de motivation"],
        source: "Ajout manuel",
        tags: tags,
        remote: remote,
        nouvelle: true,
        dateRepere: new Date().toISOString().slice(0,10)
    };

    let offresManuelles =
    JSON.parse(localStorage.getItem("offresManuelles")) || [];

    offresManuelles.push(offre);

    localStorage.setItem("offresManuelles", JSON.stringify(offresManuelles));

    offres.push(offre);

    // Réinitialise le formulaire
    document.getElementById("offreManuelleMetier").value = "";
    document.getElementById("offreManuelleEntreprise").value = "";
    document.getElementById("offreManuelleLieu").value = "";
    document.getElementById("offreManuelleContact").value = "";
    document.getElementById("offreManuelleTags").value = "";
    document.getElementById("offreManuelleRemote").checked = false;

    afficherOffresRemote();
    afficherToutesLesOffres();
    afficherListeOffresManuelles();

    alert("✅ Offre ajoutée : " + metier + " chez " + entreprise);

}

function afficherListeOffresManuelles(){

    let zone = document.getElementById("listeOffresManuelles");
    if(!zone) return;

    let offresManuelles =
    JSON.parse(localStorage.getItem("offresManuelles")) || [];

    if(offresManuelles.length === 0){
        zone.innerHTML = "";
        return;
    }

    let html = "<h4>Vos offres ajoutées manuellement</h4>";

    offresManuelles.forEach(o => {
        html += `
        <div class="document">
        ${o.metier} — ${o.entreprise} (${o.lieu})
        <button onclick="supprimerOffreManuelle(${o.id})">🗑️ Supprimer</button>
        </div>
        `;
    });

    zone.innerHTML = html;

}

function supprimerOffreManuelle(id){

    let offresManuelles =
    JSON.parse(localStorage.getItem("offresManuelles")) || [];

    offresManuelles = offresManuelles.filter(o => o.id !== id);

    localStorage.setItem("offresManuelles", JSON.stringify(offresManuelles));

    offres = offres.filter(o => o.id !== id);

    afficherOffresRemote();
    afficherToutesLesOffres();
    afficherListeOffresManuelles();

}

function construireCarteOffre(offre, score){

    let badgeNouveau = offre.nouvelle ? `<span class="badge-nouveau">🆕 Nouveau</span>` : "";
    let dejaLue = offreEstLue(offre);
    let badgeLue = dejaLue ? `<p class="badge-lue"><span style="background:#e8f5e9;color:#2e7d32;padding:2px 10px;border-radius:10px;font-size:0.9em;">✅ Offre lue</span></p>` : "";

    let indicationExpiration = "";
    if(offre.dateLimite){
        let fin = new Date(offre.dateLimite);
        if(!isNaN(fin.getTime())){
            let joursRestants = Math.ceil((fin.getTime() + 24 * 60 * 60 * 1000 - Date.now()) / (24 * 60 * 60 * 1000));
            let dateTexte = fin.toLocaleDateString("fr-FR", { day:"numeric", month:"long", year:"numeric", timeZone:"UTC" });
            indicationExpiration = `<p><small>⏳ Date limite : ${dateTexte}` +
                (joursRestants > 0 ? ` (${joursRestants} jour(s) restant(s))` : ``) + `</small></p>`;
        }
    }

    let niveauReq = niveauRequisOffre(offre);
    let datePub = "";
    if(offre.datePublication){
        let d = new Date(offre.datePublication);
        if(!isNaN(d.getTime())) datePub = d.toLocaleDateString("fr-FR", { day:"numeric", month:"long", year:"numeric", timeZone:"UTC" });
    }
    let detailsOffre = [
        niveauReq ? `<p>🎓 Niveau demandé : ${NIVEAUX_ETUDES[niveauReq] || ""}</p>` : `<p>🎓 Niveau d'études : non précisé</p>`,
        offre.experience ? `<p>💼 Expérience : ${echapperHtmlOffre(offre.experience)}</p>` : "",
        offre.contrat ? `<p>📄 Contrat : ${echapperHtmlOffre(offre.contrat)}</p>` : "",
        offre.salaire ? `<p>💰 Salaire : ${echapperHtmlOffre(offre.salaire)}</p>` : "",
        datePub ? `<p>📅 Publiée le ${datePub}</p>` : "",
        offre.resume ? `<p><small>${echapperHtmlOffre(offre.resume)}</small></p>` : "",
        offre.competences ? `<p><small>🛠 ${echapperHtmlOffre(offre.competences)}</small></p>` : ""
    ].join("");

    return `
    <div class="offre" data-offre-id="${offre.id}">
    <h3>${offre.metier} ${badgeNouveau}</h3>
    <p>🏢 ${offre.entreprise}</p>
    <p>📍 ${offre.lieu}</p>
    ${offre.remote ? `<p><span class="badge-remote">🌍 Télétravail</span></p>` : ""}
    ${(typeof score === "number") ? `<p>⭐ Compatibilité : ${score}%</p>` : ""}
    ${offre.source ? `<p>🌐 Source : ${offre.source}</p>` : ""}
    <p><span class="mode-envoi">${offre.mode === "email" ? "📧 Réponse par email" : "🌐 Réponse via site web"}</span></p>
    ${detailsOffre}
    ${indicationExpiration}
    ${badgeLue}
    <button type="button" class="bouton-lire-offre" style="background:#fff;color:#1565c0;border:2px solid #1565c0;margin-bottom:8px;" onclick="lireOffre(${offre.id})">
    ${dejaLue ? "👁 Relire l'offre" : "👁 Lire l'offre"}
    </button>
    <button onclick="choisirOffre(${offre.id})">
    🚀 Préparer cette candidature
    </button>
    <button type="button" class="bouton-ignorer-offre" style="background:#fff;color:#777;border:1px solid #bbb;margin-top:8px;" onclick="ignorerOffre(${offre.id})">
    🙅 Pas intéressé
    </button>
    </div>
    `;

}

//////////////////////////////////////////////////////
// 👁 LIRE L'OFFRE AVANT DE PRÉPARER LES DOCUMENTS + RETOUR SUR L'OFFRE
//////////////////////////////////////////////////////

function lireOffresLues(){
    try{ return JSON.parse(localStorage.getItem("offresLues")) || {}; }catch(e){ return {}; }
}

function offreEstLue(offre){
    return !!lireOffresLues()[cleOffreRecherche(offre)];
}

function marquerOffreLue(offre){

    let lues = lireOffresLues();
    let maintenant = Date.now();

    lues[cleOffreRecherche(offre)] = maintenant;

    // on oublie les offres lues il y a plus de 30 jours
    Object.keys(lues).forEach(c => {
        if(maintenant - lues[c] > 30 * 24 * 60 * 60 * 1000) delete lues[c];
    });

    try{ localStorage.setItem("offresLues", JSON.stringify(lues)); }catch(e){}

    // Met à jour les cartes déjà affichées (badge + texte du bouton)
    document.querySelectorAll('[data-offre-id="' + offre.id + '"]').forEach(carte => {
        if(!carte.querySelector(".badge-lue")){
            let bouton = carte.querySelector(".bouton-lire-offre");
            if(bouton){
                bouton.insertAdjacentHTML("beforebegin",
                    '<p class="badge-lue"><span style="background:#e8f5e9;color:#2e7d32;padding:2px 10px;border-radius:10px;font-size:0.9em;">✅ Offre lue</span></p>');
            }
        }
        let bouton = carte.querySelector(".bouton-lire-offre");
        if(bouton) bouton.textContent = "👁 Relire l'offre";
    });

}

function ongletActifId(){
    return ONGLETS_VALIDES.find(id => {
        let section = document.getElementById(id);
        return section && section.style.display !== "none";
    }) || "resultats";
}

// Retient quelle offre l'utilisateur consultait, pour y revenir ensuite.
function memoriserRetourOffre(id, attendreLeRetour){
    try{
        sessionStorage.setItem("retourOffre", JSON.stringify({
            id: id,
            onglet: ongletActifId(),
            attendre: !!attendreLeRetour
        }));
    }catch(e){}
}

// Ramène l'écran sur la carte de l'offre consultée (onglet Offres, section
// dépliée si besoin, carte centrée et entourée un instant).
function revenirALOffre(){

    let r = null;
    try{ r = JSON.parse(sessionStorage.getItem("retourOffre")); }catch(e){}

    if(!r) return;

    r.attendre = false;
    try{ sessionStorage.setItem("retourOffre", JSON.stringify(r)); }catch(e){}

    afficherOnglet(r.onglet || "resultats");

    setTimeout(() => {

        let cartes = Array.from(document.querySelectorAll('[data-offre-id="' + r.id + '"]'));
        if(cartes.length === 0) return;

        let carte = cartes.find(c => c.offsetParent !== null) || cartes[0];

        // Carte cachée dans « Voir X offre(s) de plus » : on déplie la liste
        let reste = carte.closest('[id$="_reste"]');
        if(reste && reste.style.display === "none"){
            reste.style.display = "block";
            let bouton = reste.nextElementSibling;
            if(bouton && bouton.classList.contains("bouton-voir-plus")){
                bouton.textContent = "▲ Réduire";
            }
        }

        carte.scrollIntoView({block:"center"});
        carte.style.transition = "box-shadow 0.3s";
        carte.style.boxShadow = "0 0 0 3px #1565c0";
        setTimeout(() => { carte.style.boxShadow = ""; }, 3000);

    }, 80);

}

// 👁 Ouvre l'offre sur son site d'origine pour la lire AVANT de préparer
// les documents. Au retour dans l'appli, on retombe sur la même offre.
function lireOffre(id){

    let offre = offres.find(o => o.id === id);

    if(!offre){
        alert("Offre introuvable.");
        return;
    }

    marquerOffreLue(offre);

    let lien = (offre.contact || "").trim();

    if(offre.mode !== "email" && /^https?:\/\//i.test(lien)){

        memoriserRetourOffre(id, true);
        if(!window.open(lien, "_blank")){ window.location.href = lien; }

    } else {

        // Offre à postuler par email : pas de page à ouvrir -> panneau de lecture
        memoriserRetourOffre(id, false);
        afficherPanneauOffre(offre);

    }

}

// 📖 Panneau de lecture d'une offre (remplace l'ancien alert()).
// N'affiche que les infos réellement connues : les valeurs vides ou
// du type « Voir l'annonce » / « non précisé » sont ignorées.
function valeurOffreUtile(v){
    let t = String(v == null ? "" : v).trim();
    if(!t) return "";
    if(/^(voir l'annonce|non pr[ée]cis[ée]e?|n\/a|-)$/i.test(t)) return "";
    return t;
}

function fermerPanneauOffre(){
    let p = document.getElementById("panneauOffre");
    if(p) p.remove();
}

function afficherPanneauOffre(offre){

    fermerPanneauOffre();

    let h = echapperHtmlOffre;
    let entreprise = valeurOffreUtile(offre.entreprise);
    let lieu = valeurOffreUtile(offre.lieu);
    let description = valeurOffreUtile(offre.description) || valeurOffreUtile(offre.resume);
    let contact = (offre.contact || "").trim();
    let estEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);
    let lien = valeurOffreUtile(offre.url || offre.lien || offre.lienAnnonce);
    if(!lien && /^https?:\/\//i.test(contact)) lien = contact;

    let lignes = [
        entreprise ? `<p>🏢 ${h(entreprise)}</p>` : "",
        lieu ? `<p>📍 ${h(lieu)}</p>` : "",
        valeurOffreUtile(offre.contrat) ? `<p>📄 Contrat : ${h(offre.contrat)}</p>` : "",
        valeurOffreUtile(offre.experience) ? `<p>💼 Expérience : ${h(offre.experience)}</p>` : "",
        valeurOffreUtile(offre.salaire) ? `<p>💰 Salaire : ${h(offre.salaire)}</p>` : "",
        valeurOffreUtile(offre.dateLimite) ? `<p>⏳ Date limite : ${h(offre.dateLimite)}</p>` : "",
        valeurOffreUtile(offre.source) ? `<p>🌐 Source : ${h(offre.source)}</p>` : ""
    ].join("");

    let texte = description
        ? `<div style="white-space:pre-wrap;background:#f5f5f5;border-radius:10px;padding:10px;margin:10px 0;">${h(description)}</div>`
        : `<p style="background:#fff8e1;border-radius:10px;padding:10px;margin:10px 0;">ℹ️ Cette offre ne contient pas de description détaillée. Seule l'adresse de candidature est connue : vérifiez l'annonce d'origine avant de postuler.</p>`;

    let boutons = "";
    if(estEmail){
        boutons += `<a href="mailto:${encodeURIComponent(contact).replace(/%40/g,"@")}?subject=${encodeURIComponent("Candidature : " + (offre.metier || ""))}" style="display:block;text-align:center;background:#1565c0;color:#fff;padding:12px;border-radius:10px;text-decoration:none;margin-bottom:8px;">📧 Postuler par email</a>`;
    }
    if(lien){
        boutons += `<a href="${h(lien)}" target="_blank" rel="noopener" style="display:block;text-align:center;background:#fff;color:#1565c0;border:2px solid #1565c0;padding:10px;border-radius:10px;text-decoration:none;margin-bottom:8px;">🌐 Ouvrir l'annonce d'origine</a>`;
    }

    let fond = document.createElement("div");
    fond.id = "panneauOffre";
    fond.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:9999;display:flex;align-items:flex-end;justify-content:center;";
    fond.onclick = (e) => { if(e.target === fond) fermerPanneauOffre(); };
    fond.innerHTML = `
    <div style="background:#fff;color:#222;width:100%;max-width:560px;max-height:85vh;overflow-y:auto;border-radius:18px 18px 0 0;padding:16px;box-sizing:border-box;">
        <h3 style="margin:0 0 8px 0;">📋 ${h(offre.metier || "Offre")}</h3>
        ${lignes}
        ${estEmail ? `<p>📧 Candidature par email : <b>${h(contact)}</b></p>` : ""}
        ${texte}
        ${boutons}
        <button type="button" onclick="fermerPanneauOffre()" style="width:100%;margin-top:4px;">Fermer</button>
        <p style="margin:8px 0 0 0;"><small>Si l'offre vous convient, fermez ce panneau puis appuyez sur « Préparer cette candidature ».</small></p>
    </div>`;
    document.body.appendChild(fond);

}

// Retour dans l'appli après avoir lu l'offre sur son site
document.addEventListener("visibilitychange", () => {
    if(document.visibilityState !== "visible") return;
    let r = null;
    try{ r = JSON.parse(sessionStorage.getItem("retourOffre")); }catch(e){}
    if(r && r.attendre) revenirALOffre();
});

// Bouton Retour du téléphone pendant la préparation : retour sur l'offre
window.addEventListener("popstate", () => {
    revenirALOffre();
});

//////////////////////////////////////////////////////
// 📂 SECTIONS D'OFFRES DÉPLIABLES
// Chaque section (Nouvelles offres, Recommandées, Télétravail...) a un grand
// titre lisible en haut, avec le nombre d'offres, et se déroule / se replie
// d'un simple appui sur le titre.
//////////////////////////////////////////////////////
const SECTIONS_OFFRES = {
  offresNouvelles:    { titre: "💼 Offres",                     ouverte: true },
  offresGuinee:       { titre: "📍 Offres en Guinée",           ouverte: true },
  offresAVerifier:    { titre: "🔍 Niveau d'études à vérifier", ouverte: false }
};

function injecterStyleSectionsOffres(){
  if(document.getElementById("styleSectionsOffres")) return;
  let style = document.createElement("style");
  style.id = "styleSectionsOffres";
  style.textContent = `
    details.section-offres{margin:14px 0;border:1px solid #c9d6ea;border-radius:12px;background:#fff;overflow:hidden}
    details.section-offres>summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:10px;
      padding:14px 16px;font-size:1.2rem;font-weight:700;line-height:1.3;background:#eaf1fc;color:#0b3d91;
      -webkit-tap-highlight-color:transparent}
    details.section-offres>summary::-webkit-details-marker{display:none}
    details.section-offres>summary::after{content:"▼";margin-left:auto;font-size:.85rem;transition:transform .2s}
    details.section-offres[open]>summary::after{transform:rotate(180deg)}
    details.section-offres .section-offres-nb{background:#0b3d91;color:#fff;border-radius:999px;
      padding:2px 10px;font-size:.85rem;font-weight:600}
    details.section-offres>*:not(summary){padding:10px 12px}
  `;
  document.head.appendChild(style);
}

// Transforme (une seule fois) « titre + zone d'offres » en section dépliable.
function garantirEnteteDepliable(idZone){
  let zone = document.getElementById(idZone);
  let infos = SECTIONS_OFFRES[idZone];
  if(!zone || !infos) return;
  if(zone.closest("details.section-offres")) return;

  injecterStyleSectionsOffres();

  let precedent = zone.previousElementSibling;
  let ancienTitre = (precedent && /^H[1-6]$/.test(precedent.tagName)) ? precedent : null;

  // Petit texte d'aide éventuel entre l'ancien titre et la zone (cas des
  // sections créées par garantirSectionOffres) : il suit la section.
  let aide = null;
  if(!ancienTitre && precedent && precedent.tagName === "P"
     && precedent.previousElementSibling && /^H[1-6]$/.test(precedent.previousElementSibling.tagName)){
    aide = precedent;
    ancienTitre = precedent.previousElementSibling;
  }

  let details = document.createElement("details");
  details.className = "section-offres";
  details.open = !!infos.ouverte;

  let resume = document.createElement("summary");
  resume.innerHTML = `<span>${infos.titre}</span><span class="section-offres-nb" id="${idZone}_nb">0</span>`;
  details.appendChild(resume);

  zone.parentNode.insertBefore(details, ancienTitre || zone);
  if(aide) details.appendChild(aide);
  details.appendChild(zone);
  if(ancienTitre) ancienTitre.style.display = "none";
}

function majNombreSection(idZone, total){
  let nb = document.getElementById(idZone + "_nb");
  if(nb) nb.textContent = String(total || 0);
}

const NOMBRE_INITIAL_PAR_SECTION = 3;

function rendreSectionRepliable(idConteneur, items, construireCarte, messageVide, nombreInitial){

    let zone = document.getElementById(idConteneur);

    if(!zone) return;

    garantirEnteteDepliable(idConteneur);
    majNombreSection(idConteneur, items ? items.length : 0);

    if(!items || items.length === 0){
        zone.innerHTML = messageVide || "Aucune offre pour le moment.";
        return;
    }

    let n = nombreInitial || NOMBRE_INITIAL_PAR_SECTION;
    let visibles = items.slice(0, n);
    let cachees = items.slice(n);

    let html = visibles.map(construireCarte).join("");

    if(cachees.length > 0){

        let idReste = idConteneur + "_reste";
        let texteBouton = `▼ Voir ${cachees.length} offre(s) de plus (${items.length} au total)`;

        html += `<div id="${idReste}" style="display:none;">${cachees.map(construireCarte).join("")}</div>`;
        html += `<button type="button" class="bouton-voir-plus" data-texte-ouvert="${texteBouton}" onclick="basculerAffichage('${idReste}', this)">${texteBouton}</button>`;

    }

    zone.innerHTML = html;

}

function basculerAffichage(idZone, bouton){

    // Zone cherchée par son id, sinon directement avant le bouton
    let zone = document.getElementById(idZone) || (bouton && bouton.previousElementSibling);

    if(!zone) return;

    let estMasque = (zone.style.display === "none");

    zone.style.display = estMasque ? "block" : "none";

    if(bouton){
        bouton.textContent = estMasque ? "▲ Réduire" : bouton.dataset.texteOuvert;
    }

    // Les offres supplémentaires s'ouvrent AU-DESSUS du bouton : sans
    // défilement on ne voit rien changer. On amène donc l'écran dessus
    // (ou on remonte en haut de la section quand on réduit).
    try{
        if(estMasque && zone.firstElementChild){
            zone.firstElementChild.scrollIntoView({behavior:"smooth", block:"start"});
        } else if(!estMasque && zone.parentElement){
            zone.parentElement.scrollIntoView({behavior:"smooth", block:"start"});
        }
    }catch(e){}

}

function afficherOffresRecommandees(resultats){

    // Une offre nouvelle n'apparaît QUE dans « Nouvelles offres ».
    let npAff = niveauProfilCourant();
    resultats = resultats.filter(r => categorieOffre(r.offre, npAff) === "A");
    let toutesRecommandees = resultats;
    resultats = resultats.filter(r => !r.offre.nouvelle);

    if(resultats.length === 0 && toutesRecommandees.length > 0){
        rendreSectionRepliable(
            "offresRecommandees",
            [],
            null,
            "✨ Les offres qui correspondent à votre profil sont toutes nouvelles : elles sont dans « Nouvelles offres » ci-dessous."
        );
        return;
    }

    if(resultats.length === 0){
        rendreSectionRepliable(
            "offresRecommandees",
            [],
            null,
            "😔 Aucune offre ne correspond précisément à votre profil pour le moment. Consultez les autres offres ci-dessous pour élargir votre recherche."
        );
        return;
    }

    rendreSectionRepliable(
        "offresRecommandees",
        resultats,
        (r) => construireCarteOffre(r.offre, r.score)
    );

}

//////////////////////////////////////////////////////
// 🌍 TÉLÉTRAVAIL — offres marquées remote:true
//////////////////////////////////////////////////////

function afficherOffresRemote(){

    let npRem = niveauProfilCourant();
    let offresRemote = offres.filter(o => o.remote && !o.nouvelle && categorieOffre(o, npRem) === "A");

    rendreSectionRepliable(
        "offresRemote",
        offresRemote,
        (o) => construireCarteOffre(o),
        "Aucune offre en télétravail pour le moment — relancez une recherche pour en récupérer de nouvelles."
    );

}


//////////////////////////////////////////////////////
// 📍 OFFRES EN GUINÉE — toutes les offres situées en Guinée
//////////////////////////////////////////////////////

function estOffreGuinee(o){
    let t = normaliserTexte((o.lieu || "") + " " + (o.pays || "") + " " + (o.source || ""));
    if(/equatorial|bissau|papua|papouasie|new guinea/.test(t)) return false;
    return /guinee|guinea|conakry|coyah|dubreka|kindia|boke|labe|mamou|kankan|nzerekore|faranah/.test(t);
}

function garantirZoneGuinee(){
    if(document.getElementById("offresGuinee")) return;
    let ancre = document.getElementById("offresNouvelles");
    if(ancre) ancre = ancre.closest("details.section-offres") || ancre;
    if(!ancre || !ancre.parentNode) return;
    let bloc = document.createElement("div");
    bloc.innerHTML = htmlBoutonRechercheApprofondie() + `<h2>📍 Offres en Guinée</h2><div id="offresGuinee"></div>`;
    chargerCompteurCredits(false);
    ancre.parentNode.insertBefore(bloc, ancre);
}

function afficherOffresGuinee(){
    garantirZoneGuinee();
    let np = niveauProfilCourant();
    let liste = offres.filter(o => !o.nouvelle && estOffreGuinee(o) && categorieOffre(o, np) === "A");
    rendreSectionRepliable(
        "offresGuinee",
        liste,
        (o) => construireCarteOffre(o),
        "Aucune offre en Guinée pour le moment — relancez une recherche."
    );
}


//////////////////////////////////////////////////////
// 🔎 RECHERCHE APPROFONDIE PAR IA (Guinée)
//////////////////////////////////////////////////////

function htmlBoutonRechercheApprofondie(){
    return `<div id="blocRechercheApprofondie"><button type="button" id="boutonRechercheApprofondie" onclick="lancerRechercheApprofondie('guinee')">🔎 Recherche approfondie IA (Guinée)</button>` +
        `<p id="statutRechercheApprofondie"><small>L'IA cherche sur le web, lit les annonces et garde celles qui vous correspondent. Cela peut prendre 30 à 60 secondes.</small></p>` +
        `<button type="button" id="boutonRechercheMonde" onclick="lancerRechercheApprofondie('monde')">🌍 Recherche approfondie IA (monde)</button>` +
        `<p id="statutRechercheMonde"><small>Toutes les offres hors Guinée, quel que soit le secteur. Au clic, on vous demande le niveau d'études maximum.</small></p>` +
        `<p id="compteurCredits"></p></div>`;
}

// 💳 Compteur de crédits de recherche (Tavily : 1 000 crédits gratuits par mois)
let creditsMemo = null, creditsMemoHeure = 0;
async function chargerCompteurCredits(forcer){
    let el = document.getElementById("compteurCredits");
    if(!el) return;
    try{
        let d = creditsMemo;
        if(forcer || !d || Date.now() - creditsMemoHeure > 300000){
            let r = await fetch(URL_WORKER_API + "/api/credits" + (forcer ? "?force=1" : ""), { signal: AbortSignal.timeout(10000) });
            d = await r.json();
            creditsMemo = d; creditsMemoHeure = Date.now();
            el = document.getElementById("compteurCredits");
            if(!el) return;
        }
        if(!d.configure || d.erreur || d.limite == null){ el.innerHTML = ""; return; }
        let msg = `💳 Crédits de recherche : <b>${d.restant}</b> / ${d.limite} restants ce mois-ci (environ ${d.recherchesRestantes} recherches approfondies)`;
        if(d.restant <= 0){
            msg = `⚠️ Crédits Tavily épuisés pour ce mois-ci : la recherche passe automatiquement aux moteurs de secours (Exa, Firecrawl). Ils reviennent le mois prochain.`;
        } else if(d.recherchesRestantes <= 5){
            msg = `⚠️ ` + msg + ` — bientôt épuisés.`;
        }
        if(d.firecrawl && d.firecrawl.restant != null){
            msg += `<br>🔥 Secours Firecrawl : <b>${d.firecrawl.restant}</b>` + (d.firecrawl.limite != null ? ` / ${d.firecrawl.limite}` : ``) + ` crédits restants`;
        }
        el.innerHTML = "<small>" + msg + "</small>";
    }catch(e){
        el.innerHTML = "";
    }
}

// 🎓 Boîte de saisie du niveau d'études maximum (recherche « monde »).
// Accepte un numéro (1 à 7) ou un texte (« bac+2 », « licence », « master »…).
// Renvoie le niveau (1-7), ou 0 si l'utilisateur annule.
function demanderNiveauMaximum(){
    let defaut = "";
    try{ defaut = localStorage.getItem("niveauMaxMonde") || ""; }catch(e){}
    let invite = "🎓 Quel est le niveau d'études MAXIMUM demandé par les offres que vous voulez ?\n\n" +
        "1 = Sans diplôme\n2 = BEPC\n3 = Baccalauréat\n4 = Bac+2 (BTS, DUT)\n5 = Licence (Bac+3)\n6 = Master / Ingénieur (Bac+5)\n7 = Doctorat\n\n" +
        "Tapez le numéro ou le diplôme (ex : 4 ou bac+2) :";
    for(let essai = 0; essai < 3; essai++){
        let saisie = prompt(invite, defaut);
        if(saisie === null) return 0;
        saisie = String(saisie).trim();
        let n = /^[1-7]$/.test(saisie) ? Number(saisie) : detecterNiveauDiplome(saisie, true);
        if(n >= 1 && n <= 7){
            try{ localStorage.setItem("niveauMaxMonde", String(n)); }catch(e){}
            return n;
        }
        invite = "⚠️ Je n'ai pas compris « " + saisie + " ».\n\nTapez un numéro de 1 à 7 (4 = Bac+2, 5 = Licence, 6 = Master) :";
    }
    return 0;
}

async function lancerRechercheApprofondie(zone){
    let monde = (zone === "monde");
    let bouton = document.getElementById(monde ? "boutonRechercheMonde" : "boutonRechercheApprofondie");
    let statut = document.getElementById(monde ? "statutRechercheMonde" : "statutRechercheApprofondie");
    let profil = null;
    try{ profil = JSON.parse(localStorage.getItem("profil")); }catch(e){}

    // Le bouton « monde » ne tient pas compte du métier : seul le niveau maximum choisi compte.
    if(!monde && (!profil || !profil.metier)){
        if(statut) statut.innerHTML = "⚠️ Renseignez d'abord le métier recherché dans votre profil.";
        return;
    }
    profil = profil || {};

    // Recherche « monde » : on demande d'abord le niveau d'études maximum voulu
    let niveauMax = 4;
    let essaiMonde = 0;
    if(monde){
        niveauMax = demanderNiveauMaximum();
        if(!niveauMax){
            if(statut) statut.innerHTML = "↩️ Recherche annulée : aucun niveau choisi.";
            return;
        }
        // Numéro d'essai : chaque nouvelle recherche cherche d'autres intitulés de poste
        try{
            essaiMonde = (Number(localStorage.getItem("essaiMonde")) || 0) + 1;
            localStorage.setItem("essaiMonde", String(essaiMonde));
        }catch(e){}
    }

    if(bouton) bouton.disabled = true;
    if(statut) statut.innerHTML = "🔎 Recherche approfondie en cours…" + (monde ? " (niveau max : " + (NIVEAUX_ETUDES[niveauMax] || niveauMax) + ")" : "") + " 30 à 60 secondes, ne quittez pas la page.";

    try{
        let reponse = await fetch(URL_WORKER_API + "/api/deep-search", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(monde ? {
                zone: "monde",
                sansSecteur: true,
                niveauMax: niveauMax,
                essai: essaiMonde
            } : {
                zone: "guinee",
                metier: profil.metier,
                formation: profil.formation || "",
                competences: profil.competences || "",
                ville: profil.ville || profil.lieu || ""
            }),
            signal: AbortSignal.timeout(120000)
        });
        if(!reponse.ok) throw new Error("HTTP " + reponse.status);
        let data = await reponse.json();
        let jobs = data.jobs || [];
        if(monde) jobs.forEach(o => { o.sansSecteur = true; o.niveauMaxVoulu = niveauMax; });

        let diag = (data.diagnostic || []).map(d =>
            d.erreur ? `${d.requete || d.etape} : ❌ ${d.erreur}` : `${d.requete || d.etape} : ${d.compte}`
        ).join("<br>");

        if(jobs.length === 0){
            if(statut) statut.innerHTML = "😕 Aucune annonce pertinente trouvée cette fois.<br><small>" + diag + "</small>";
            expliquerRechercheIAVide(data);
        } else {
            let bilan = await genererResultatsRecherche(jobs, "Recherche IA : ✅ " + jobs.length + " offre(s)<br>" + diag, profil);
            if(statut){
                let nb = bilan && typeof bilan.nouvelles === "number" ? bilan.nouvelles : null;
                statut.innerHTML = nb === 0
                    ? `ℹ️ ${jobs.length} annonce(s) lues par l'IA (${data.moteur}), mais aucune nouvelle : elles sont déjà dans votre liste.`
                    : nb > 0
                        ? `✅ ${nb} nouvelle(s) annonce(s) sur ${jobs.length} trouvée(s) par l'IA (${data.moteur}). Vérifiez toujours l'annonce d'origine avant de postuler.`
                        : `✅ ${jobs.length} annonce(s) trouvée(s) par l'IA (${data.moteur}). Vérifiez toujours l'annonce d'origine avant de postuler.`;
            }
        }
    }catch(e){
        console.error("Recherche approfondie :", e);
        if(statut) statut.innerHTML = "❌ La recherche approfondie a échoué (" + e.message + "). Réessayez dans un moment.";
        journaliser("recherche IA", false, "Échec : " + expliquerErreurReseau(e));
        assistantDit("❌ La recherche approfondie IA a échoué : " + expliquerErreurReseau(e) + ". Réessayez dans un moment.");
    }finally{
        if(bouton) bouton.disabled = false;
        chargerCompteurCredits(true);
    }
}

//////////////////////////////////////////////////////
// 📂 TOUTES LES AUTRES OFFRES — séparées en deux sections :
// les nouvelles offres de la dernière recherche, et les anciennes offres
// (récupérées lors de recherches précédentes, toujours dans leur délai
// de validité de 2 semaines). Sans limite de nombre, seul l'affichage
// initial est replié.
//////////////////////////////////////////////////////

function afficherToutesLesOffres(resultats){

    let idsRecommandees = new Set((resultats || []).map(r => r.offre.id));

    // Toute offre nouvelle (télétravail, recommandée ou autre) est listée ici
    // et UNIQUEMENT ici : elle n'apparaît dans aucune autre section.
    let npTous = niveauProfilCourant();
    // Liste unique « Offres » : les nouvelles + toutes les autres offres
    // (sauf celles de la section Guinée et celles « à vérifier »).
    let nouvelles = offres.filter(o => o.nouvelle || (!estOffreGuinee(o) && categorieOffre(o, npTous) !== "B"));

    rendreSectionRepliable(
        "offresNouvelles",
        nouvelles,
        (o) => {
            let cat = categorieOffre(o, npTous);
            let note = cat === "B" ? `<p><small>🔍 Niveau d'études non précisé : lisez l'annonce avant de postuler.</small></p>`
                     : cat === "C" ? `<p><small>🌱 Offre ouverte aux débutants.</small></p>` : "";
            return note + construireCarteOffre(o);
        },
        "Aucune offre pour le moment — relancez une recherche."
    );

    afficherOffresGuinee();
    afficherSectionsNiveau();
    remonterNouvellesOffresEnHaut();

}

//////////////////////////////////////////////////////
// 🔎 RECHERCHE LIBRE — filtre en direct sur toutes les offres chargées.
//////////////////////////////////////////////////////

// 🧠 MOTEUR DE RECHERCHE BILINGUE (FR/EN) — partagé par la barre de
// recherche et par le classement selon le profil.
// Chaque groupe = des mots équivalents : taper l'un cherche tous les autres.
const GROUPES_SYNONYMES = [
    // 🌐 Groupes généraux
    ["teletravail","remote","a distance","distance","work from home","wfh","anywhere","home based"],
    ["stage","stagiaire","intern","internship"],
    ["freelance","independant","pigiste","freelancer","contractor","self employed"],
    ["informatique","it","computer","technologie","numerique"],
    ["web","site web","website","internet"],
    ["gestionnaire","manager","gestion","management","responsable"],
    ["ingenieur","engineer","engineering","ingenierie"],
    ["sante","health","healthcare","sanitaire","medical"],
    // 💼 Métiers, du plus recherché au moins recherché (estimation) — libellés FR/EN issus d'ESCO (UE) + ajouts manuels
    ["comptable","accountant","accounting technician","bookkeeper","accounting supervisor","accounting officer","certified public accountant","financial accountant","cost accountant","comptabilite","aide comptable","assistant comptable","accounting","accounts assistant"],
    ["assistant administratif","assistante administrative","administrative assistant","office clerk","office administrator","agent administratif","secretaire administratif","admin assistant","office assistant"],
    ["secretaire","secretary","personal assistant","executive secretary","secretaire de direction","assistant de direction","assistante de direction","executive assistant"],
    ["operateur de saisie","operatrice de saisie","data entry clerk","data entry operator","data entry officer","agent de saisie","saisie de donnees","saisie","encodage","dactylo","back office","backoffice","data entry","typist","encoder"],
    ["commercial","agent commercial","attache commercial","delegue commercial","representant commercial","technico commercial","sales","sales representative","sales executive","business developer","business development","sales agent"],
    ["vendeur","vendeuse","conseiller de vente","vente","salesperson","sales assistant","shop assistant","retail"],
    ["chauffeur","conducteur","chauffeur livreur","livreur","livreuse","coursier","driver","delivery driver","courier","delivery"],
    ["developpeur web","developpeuse web","developpeuse internet","developpeur internet","concepteur web","conceptrice web","web developer","web application developer","web developers","web engineer","web specialist","web programmer","developpeur front end","developpeur full stack","integrateur web","frontend developer","full stack developer","backend developer"],
    ["developpeur","developpeuse","developpeur logiciel","developpeur informatique","programmeur","developpeur mobile","developpeur android","developer","software developer","software engineer","programmer","mobile developer"],
    ["informaticien","informaticienne","technicien informatique","technicien support informatique","support informatique","technicien de maintenance informatique","administrateur systeme","administrateur reseau","it technician","it support","helpdesk","help desk","system administrator","network administrator","it specialist"],
    ["electricien","electricienne","electrician","installation electrician","maintenance electrician","electrical maintenance technician","electrical systems installer","electrical installer","electrical services installer","electricien batiment","electricien industriel"],
    ["mecanicien","mecanicien auto","mecanicien automobile","technicien automobile","mechanic","auto mechanic","car mechanic","automotive technician"],
    ["enseignant","enseignante","professeur","instituteur","institutrice","professeur des ecoles","enseignant du secondaire","repetiteur","enseignement","education","teacher","school teacher","professor","tutor","lecturer","teaching"],
    ["formateur","formatrice","animateur de formation","trainer","training officer","instructor","facilitator"],
    ["infirmier","infirmiere","infirmier diplome d etat","aide soignant","aide soignante","nurse","registered nurse","nursing assistant"],
    ["medecin","medecin generaliste","docteur","doctor","physician","general practitioner"],
    ["maieuticien","sage femme","midwife","community midwife"],
    ["pharmacien","pharmacienne","pharmacien en officine","pharmacienne en officine","pharmacist","practitioner of pharmacy","dispensing chemist","retail pharmacist","pharmacy practitioner","pharmacie","preparateur en pharmacie","pharmacy","pharmacy assistant"],
    ["hote de caisse","hotesse de caisse","agente de caisse","agent de caisse","caissier","caissiere","cashier","check out assistant","check out operator","hypermarket cashier","department store cashier","outlet centre cashier","shop cashier","supermarket cashier","caisse","checkout operator"],
    ["receptionniste","agente d accueil","agent d accueil","receptionniste standardiste","receptionist","front desk receptionist","medical receptionist","corporate receptionist","accueil","hotesse d accueil","standardiste","front desk","front desk agent","switchboard operator"],
    ["agent de securite","agente de securite","gardien","gardienne","agent de surete","agente de surete","surveillante","vigile","security guard","airport security guard","security manager","corporate security guard","garage security guard","agent de surveillance","securite","security officer","security"],
    ["cuisinier","cuisiniere","cook","grill cook","roast cook","saute cook","fry cook","chef cuisinier","commis de cuisine","chef","kitchen assistant"],
    ["serveur","serveuse","barman","barmaid","serveuse en restauration","serveur en restauration","waiter","waitress","chef de rang","waiting staff","table waiter","wait staff","server"],
    ["plombier","plombiere","plombier sanitaire","plombiere zingueuse","plombier chauffagiste","plombiere chauffagiste","aide plombier","plumber","domestic plumber","pipe worker","pipeworker","gasfitter","gas fitter"],
    ["macon","maconne","maconne briqueteuse","macon briqueteur","briqueteuse","briqueteur","bricklayer","specialist brick layer","brick laying worker","brick layer","brick laying labourer","ouvrier du batiment","ouvrier batiment","mason","construction worker"],
    ["soudeur","soudeuse","welder","gas welder","oxyacetylene welder","naval welder","steel welder","welding"],
    ["menuisier","ebeniste","charpentier","carpenter","joiner","woodworker"],
    ["ingenieur civil","ingenieur genie civil","ingenieur btp","conducteur de travaux","technicien btp","btp","civil engineer","site engineer","construction engineer","site manager"],
    ["geologue","geologist","field geologist","geologist engineer","site geologist","ingenieur des mines","ingenieur mines","technicien mines","mines","minier","mining engineer","mining technician","mine engineer","mining"],
    ["marketing","responsable marketing","charge de marketing","communication","charge de communication","community manager","chef de produit","marketing manager","marketing officer","communications officer","digital marketing","social media manager","social media"],
    ["graphiste","graphiste concepteur","graphiste conceptrice","graphiste illustrateur","graphiste illustratrice","designer graphiste","graphiste illustratice","graphic designer","graphic design expert","graphic artist","graphics designer","graphic design specialist","commercial graphic designer","designer graphique","infographiste","designer","ui designer","ux designer"],
    ["traducteur","traductrice","translator","business translator","editorial translator","sworn translator","book translator","interprete","traduction","interpreter","translation"],
    ["redacteur","redactrice","redacteur web","creation de contenu","redaction","writer","content writer","copywriter","content creator","editor"],
    ["journaliste","journalist","financial journalist","business journalist","crime journalist","reporter"],
    ["photographe","photographe retoucheur","photographe aerienne","photographe social","photographe aerien","photographe de mode","photographe d architecture","photographe publicitaire","photographer","wedding photographer","illustration photographer","aerial photographer","graphical industry photographer","itinerant photographer","technical photographer","interior photographer","videaste","cameraman","videographer","camera operator"],
    ["charge de clientele","conseiller clientele","service client","relation client","teleconseiller","teleconseillere","centre d appel","conseiller commercial","customer service","customer support","customer care","call center","customer service representative","customer success"],
    ["banque","conseiller bancaire","charge d affaires","guichetier","agent de banque","microfinance","agent de credit","bank","banking","banker","bank teller","relationship manager","loan officer","credit officer"],
    ["agent immobilier","agente immobilier","chasseuse immobilier","conseillere immobilier","negociatrice en immobilier","conseiller immobilier","negociateur immobilier","real estate agent","lettings agent","real estate sales agent","residential real estate agent","estate agents","commercial building rental agents","commercial building rental agent","letting agent","immobilier","agent commercial immobilier","promoteur immobilier","real estate","property manager","estate agent"],
    ["juriste","conseiller juridique","assistant juridique","avocat","avocate","notaire","clerc de notaire","lawyer","legal advisor","legal counsel","paralegal","legal officer","attorney","notary","legal"],
    ["auditeur","auditrice","auditeur interne","controleur de gestion","controleur financier","audit","auditor","internal auditor","financial controller","management controller"],
    ["gestionnaire de paie","paie","charge de paie","payroll","payroll officer","payroll manager"],
    ["ressources humaines","rh","charge de ressources humaines","assistant rh","responsable rh","recruteur","recruteuse","charge de recrutement","hr","human resources","hr officer","hr manager","recruiter","talent acquisition"],
    ["chef de projet","gestionnaire de projet","charge de projet","coordinateur de projet","coordinateur","coordinatrice","project manager","project coordinator","project officer","program manager","coordinator"],
    ["data","analyste","analyste de donnees","data analyste","analyste financier","business intelligence","statisticien","data analyst","analyst","data scientist","data science","business analyst","statistician","analytics"],
    ["magasinier","magasiniere","warehouse worker","warehouse picker","warehouse operator","order picker","gestionnaire de stock","gestion de stock","manutentionnaire","cariste","storekeeper","stock clerk","forklift operator","inventory"],
    ["logisticien","logistique","responsable logistique","transitaire","agent de transit","logistics","logistics officer","logistics coordinator","supply chain","freight forwarder"],
    ["acheteur","acheteuse","responsable achats","charge d achats","approvisionneur","achats","buyer","procurement","procurement officer","purchasing officer","purchasing","supply officer"],
    ["technicien de maintenance","agent de maintenance","maintenance","technicien maintenance industrielle","frigoriste","technicien froid et climatisation","maintenance technician","maintenance engineer","hvac technician"],
    ["telecom","telecommunications","technicien telecom","technicien reseau","technicien fibre optique","telecom technician","network technician","fiber optic technician","field technician"],
    ["ingenieur electricien","energie","solaire","technicien solaire","installateur solaire","electrical engineer","solar technician","solar installer","energy","renewable energy"],
    ["enqueteur","enqueteuse","agent de terrain","agent de collecte","charge de suivi evaluation","suivi evaluation","assistant social","travailleur social","humanitaire","ong","field officer","enumerator","surveyor","monitoring and evaluation","social worker","humanitarian","ngo","field agent"],
    ["agriculteur","agricultrice","agronome","ingenieur agronome","technicien agricole","eleveur","agriculture","farmer","agronomist","agricultural technician","farm worker","livestock farmer"],
    ["veterinaire","veterinaire generaliste","veterinaire general","chirurgien veterinaire","veterinaire sanitaire","chirurgienne veterinaire","general veterinarian","family vet","general veterinarians","companion animal veterinarian","comprehensive vet","food production animal veterinarian","veterinary surgeon","equine veterinarian","veterinarian","vet"],
    ["technicien de laboratoire","laborantin","laborantine","analyste de laboratoire","laboratory technician","lab technician","lab assistant","laboratory analyst"],
    ["hotellerie","hotel","tourisme","agent de voyage","femme de chambre","serveuse de bar","hospitality","tourism","travel agent","bartender","barista","front office"],
    ["coiffeur","coiffeuse","barbier","barbiere","hairdresser","hair colour specialist","wig stylist","hair cutter","hair care specialist","scalp treatment specialist","hairstyling specialist","coiffure","barber","hair stylist"],
    ["couturier","couturiere","dressmaker","seamstress","seamster","custom dressmaker","tailor","couture dressmaker","bespoke dressmaker","tailleur","styliste","styliste modeliste","couture","fashion designer"],
    ["peintre","peintre en batiment","peintre batiment","painter","house painter","decorator"],
    ["conducteur d engins","grutier","conducteur de camion","chauffeur poids lourd","chauffeur routier","heavy equipment operator","crane operator","truck driver","excavator operator"],
    ["operateur de production","operateur de machine","ouvrier de production","agent de production","agent de fabrication","production operator","production worker","factory worker","machine operator","production assistant","manufacturing"],
    ["agent d entretien","agent de nettoyage","femme de menage","technicien de surface","nettoyage","menage","cleaner","cleaning staff","janitor","housekeeper","housekeeping"],
    ["e commerce","vente en ligne","gestionnaire e commerce","online sales","ecommerce"],
    ["directeur","directrice","gerant","gerante","direction","cadre","director","general manager","supervisor","team leader","head of"]
];

// Noms de métiers proposés en suggestion, du plus recherché au moins recherché
const METIERS_POPULAIRES = ["Comptable","Assistant administratif","Secrétaire","Agent de saisie","Commercial","Vendeur","Chauffeur","Développeur web","Développeur logiciel","Informaticien","Électricien","Mécanicien","Enseignant","Formateur","Infirmier","Médecin","Sage-femme","Pharmacien","Caissier","Réceptionniste","Agent de sécurité","Cuisinier","Serveur","Plombier","Maçon","Soudeur","Menuisier","Ingénieur génie civil","Géologue / mines","Marketing / communication","Graphiste","Traducteur","Rédacteur","Journaliste","Photographe","Chargé de clientèle","Conseiller bancaire","Agent immobilier","Juriste","Auditeur / contrôle de gestion","Gestionnaire de paie","Ressources humaines","Chef de projet","Data / analyste","Magasinier","Logisticien","Responsable achats","Technicien de maintenance","Technicien télécoms","Énergie / solaire","Agent de terrain / ONG","Agriculteur","Vétérinaire","Technicien de laboratoire","Hôtellerie / tourisme","Coiffeur","Couturier","Peintre en bâtiment","Conducteur d'engins","Opérateur de production","Agent d'entretien","E-commerce","Directeur / gérant"];

const MOTS_VIDES_RECHERCHE = new Set(["de","des","du","la","le","les","un","une","en","et","au","aux","a","d","l","for","the","of","in","and","an"]);

function normaliserTexte(texte){
    return (texte || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g,"")
    .replace(/[^a-z0-9]+/g," ")
    .trim();
}

// Cherche un mot dans un texte déjà normalisé. Les mots courts (it, rh,
// ui...) doivent être un mot entier pour éviter les faux résultats.
function contientMot(texte, mot){
    if(!mot) return false;
    if(mot.length <= 3){
        return (" " + texte + " ").includes(" " + mot + " ");
    }
    return texte.includes(mot);
}

// Distance d'édition (nombre de fautes) entre deux mots, avec arrêt anticipé.
function distanceEdition(a, b, max){
    if(Math.abs(a.length - b.length) > max) return max + 1;
    let prec = Array.from({length: b.length + 1}, (_, j) => j);
    for(let i = 1; i <= a.length; i++){
        let cour = [i];
        let minLigne = i;
        for(let j = 1; j <= b.length; j++){
            let cout = a[i-1] === b[j-1] ? 0 : 1;
            cour[j] = Math.min(prec[j] + 1, cour[j-1] + 1, prec[j-1] + cout);
            if(cour[j] < minLigne) minLigne = cour[j];
        }
        if(minLigne > max) return max + 1;
        prec = cour;
    }
    return prec[b.length];
}

// Cherche un groupe de synonymes dont un terme (d'un seul mot) est proche du
// mot tapé : « comtpable » → comptable, « sasie » → saisie.
function groupeProche(mot){
    if(mot.length < 5) return null;
    let max = mot.length >= 8 ? 2 : 1;
    let meilleur = null, meilleurDist = max + 1;
    GROUPES_SYNONYMES.forEach(g => {
        g.forEach(t => {
            if(t.includes(" ") || t.length < 5) return;
            let d = distanceEdition(mot, t, max);
            if(d < meilleurDist){ meilleurDist = d; meilleur = g; }
        });
    });
    return meilleur;
}

function groupeDuMot(mot){
    let singulier = mot.replace(/s$/,"");
    return GROUPES_SYNONYMES.find(g => g.includes(mot) || g.includes(singulier)) || groupeProche(singulier) || null;
}

// Un mot du profil/de la recherche → liste de tous ses équivalents FR/EN.
function variantesMot(mot){
    let m = normaliserTexte(mot);
    return groupeDuMot(m) || [m];
}

// Transforme "saisie de données remote" en groupes : [[saisie...],[remote...]]
function analyserRequete(texteSaisi){

    let reste = " " + normaliserTexte(texteSaisi) + " ";
    let groupes = [];

    // 1) expressions de plusieurs mots connues (ex: "data entry", "saisie de donnees")
    GROUPES_SYNONYMES.forEach(g => {
        g.filter(t => t.includes(" ")).forEach(t => {
            if(reste.includes(" " + t + " ")){
                if(!groupes.includes(g)) groupes.push(g);
                reste = reste.replace(" " + t + " ", " ");
            }
        });
    });

    // 1bis) expressions de plusieurs mots écrites avec une faute
    // (« sasie de donées », « assistant administratf »)
    let motsTapes = reste.trim().split(/\s+/).filter(Boolean);
    if(motsTapes.length >= 2){
        GROUPES_SYNONYMES.forEach(g => {
            if(groupes.includes(g)) return;
            g.filter(t => t.includes(" ") && t.length >= 8).some(t => {
                let n = t.split(" ").length;
                let max = t.length >= 14 ? 2 : 1;
                for(let i = 0; i + n <= motsTapes.length; i++){
                    if(distanceEdition(motsTapes.slice(i, i + n).join(" "), t, max) <= max){
                        groupes.push(g);
                        motsTapes.splice(i, n);
                        return true;
                    }
                }
                return false;
            });
        });
        reste = " " + motsTapes.join(" ") + " ";
    }

    // 2) mots restants
    reste.trim().split(/\s+/)
    .filter(w => w.length > 1 && !MOTS_VIDES_RECHERCHE.has(w))
    .forEach(w => {
        let g = groupeDuMot(w);
        if(g){
            if(!groupes.includes(g)) groupes.push(g);
        } else {
            groupes.push([w]);
        }
    });

    return groupes;

}

function textesOffre(o){
    return {
        titre: normaliserTexte(o.metier),
        tags: normaliserTexte((o.tags || "") + (o.remote ? " remote teletravail" : "")),
        entreprise: normaliserTexte(o.entreprise),
        lieu: normaliserTexte((o.lieu || "") + " " + (o.source || ""))
    };
}

// Points d'un groupe de mots pour une offre (0 = pas trouvé).
function pointsGroupe(t, groupe){
    let meilleur = 0;
    groupe.forEach(v => {
        if(contientMot(t.titre, v)) meilleur = Math.max(meilleur, 10);
        else if(contientMot(t.tags, v)) meilleur = Math.max(meilleur, 4);
        else if(contientMot(t.entreprise, v)) meilleur = Math.max(meilleur, 3);
        else if(contientMot(t.lieu, v)) meilleur = Math.max(meilleur, 2);
    });
    return meilleur;
}

// 🔎 RECHERCHE LIBRE EN 2 TEMPS :
// 1) affichage immédiat parmi les offres déjà chargées ;
// 2) recherche élargie via le Worker (toutes les sources, pas seulement
//    les offres trouvées par le profil) : les offres qui correspondent sont
//    ajoutées à la liste, donc on peut cliquer « Préparer cette candidature ».
let minuterieRechercheWorker = null;
let numeroRechercheWorker = 0;
const cacheRechercheWorker = new Map();
const DUREE_CACHE_RECHERCHE_MS = 5 * 60 * 1000;

// 🙅 OFFRES ÉCARTÉES (« Pas intéressé ») — mémorisées sur le téléphone.
function lireOffresIgnorees(){
    try{ return JSON.parse(localStorage.getItem("offresIgnorees")) || {}; }catch(e){ return {}; }
}

function cleIgnore(o){
    return normaliserTexte((o.metier || "") + " " + (o.entreprise || ""));
}

function offreIgnoree(o){
    return !!lireOffresIgnorees()[cleIgnore(o)];
}

function ignorerOffre(id){
    let o = offres.find(x => x.id === id);
    if(!o) return;
    let ign = lireOffresIgnorees();
    ign[cleIgnore(o)] = Date.now();
    let cles = Object.keys(ign);
    if(cles.length > 300){
        cles.sort((a,b) => ign[a] - ign[b]).slice(0, cles.length - 300).forEach(c => delete ign[c]);
    }
    try{ localStorage.setItem("offresIgnorees", JSON.stringify(ign)); }catch(e){}
    document.querySelectorAll('[data-offre-id="' + id + '"]').forEach(c => { c.style.display = "none"; });
}

function cleOffreRecherche(o){
    let base = (o.metier || "") + "|" + (o.entreprise || "") + "|" + (o.source || "");
    return o.contact ? base + "|" + o.contact : base;
}

// Surligne dans les cartes affichées les mots (et synonymes) qui ont fait sortir l'offre.
function surlignerRecherche(idZone, groupes){
    let zone = document.getElementById(idZone);
    if(!zone) return;
    let termes = [...new Set(groupes.flat())].filter(t => t.length > 2).sort((a,b) => b.length - a.length);
    if(!termes.length) return;
    let motif = new RegExp("(" + termes.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "[\\s\\-]+")).join("|") + ")", "gi");
    zone.querySelectorAll(".offre h3, .offre p").forEach(el => {
        if(el.querySelector("button, mark")) return;
        Array.from(el.childNodes).forEach(n => {
            if(n.nodeType !== 3 || !n.nodeValue.trim()) return;
            // Texte sans accents pour comparer, mais on garde le texte d'origine
            let brut = n.nodeValue;
            let sans = brut.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            if(sans.length !== brut.length) return;
            motif.lastIndex = 0;
            if(!motif.test(sans)) return;
            motif.lastIndex = 0;
            let frag = document.createDocumentFragment();
            let dernier = 0, m;
            while((m = motif.exec(sans)) !== null){
                if(m.index > dernier) frag.appendChild(document.createTextNode(brut.slice(dernier, m.index)));
                let mk = document.createElement("mark");
                mk.textContent = brut.slice(m.index, m.index + m[0].length);
                frag.appendChild(mk);
                dernier = m.index + m[0].length;
                if(m[0].length === 0) motif.lastIndex++;
            }
            if(dernier < brut.length) frag.appendChild(document.createTextNode(brut.slice(dernier)));
            el.replaceChild(frag, n);
        });
    });
}

function texteSecurise(t){
    return String(t || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

// Classe une liste d'offres selon les groupes de mots de la recherche.
function classerOffresRecherche(liste, groupes, autoriserPartiel){

    let profil = null;
    try{ profil = JSON.parse(localStorage.getItem("profil")); }catch(e){}
    let groupesProfil = profil ? analyserRequete(profil.metier || "") : [];

    liste = liste.filter(o => !offreIgnoree(o));

    let notees = liste.map(o => {
        let t = textesOffre(o);
        let points = groupes.map(g => pointsGroupe(t, g));
        let trouves = points.filter(p => p > 0).length;
        let score = points.reduce((a,b) => a + b, 0);
        if(trouves === groupes.length && score > 0){
            groupesProfil.forEach(g => { if(pointsGroupe(t, g) >= 10) score += 2; });
        }
        return { offre:o, score:score, trouves:trouves };
    });

    // On exige TOUS les mots ; classement par score.
    let exacts = notees.filter(x => x.trouves === groupes.length && x.score > 0)
                       .sort((a,b) => b.score - a.score);

    if(exacts.length > 0 || !autoriserPartiel || groupes.length < 2){
        return { affiches: exacts.map(x => x.offre), partiel: false };
    }

    // Rien avec tous les mots : offres qui en contiennent au moins un.
    let partiels = notees.filter(x => x.trouves > 0)
                         .sort((a,b) => (b.trouves - a.trouves) || (b.score - a.score));
    return { affiches: partiels.map(x => x.offre), partiel: true };

}

function afficherResultatsRecherche(texteSaisi, groupes, statut, enCours){

    let zone = document.getElementById("offresRecherche");
    if(!zone) return;

    let st = statut ? `<p><small>${statut}</small></p>` : "";
    let { affiches, partiel } = classerOffresRecherche(offres, groupes, true);

    if(affiches.length === 0 && enCours){
        zone.innerHTML = st;
        return;
    }

    if(affiches.length === 0){
        zone.innerHTML = st + `<p>😔 Aucune offre ne correspond à "${texteSecurise(texteSaisi)}". Essayez un seul mot (ex : "comptable", "remote", "data").</p>`;
        return;
    }

    rendreSectionRepliable(
        "offresRecherche",
        affiches,
        (o) => construireCarteOffre(o),
        "",
        5
    );

    surlignerRecherche("offresRecherche", groupes);

    zone.insertAdjacentHTML("afterbegin",
        st + `<p><small>${partiel ? "⚠️ Aucune offre ne contient tous vos mots — voici celles qui en contiennent au moins un : " : "✅ "}${affiches.length} offre(s), les plus pertinentes d'abord.</small></p>`
    );

}

// Ajoute à la liste les offres du Worker qui n'y sont pas encore.
function ajouterOffresRecherche(liste){

    let cles = new Set(offres.map(cleOffreRecherche));
    let idSuivant = Math.max(0, ...offres.map(o => o.id || 0)) + 1;
    let ajoutees = 0;

    liste.forEach(o => {
        let cle = cleOffreRecherche(o);
        if(cles.has(cle)) return;
        cles.add(cle);
        o.id = idSuivant++;
        o.dateAjout = new Date().toISOString();
        o.nouvelle = false;
        offres.push(o);
        ajoutees++;
    });

    if(ajoutees > 0){
        try{
            localStorage.setItem("offresDynamiques", JSON.stringify(offres.filter(o => o.dateAjout)));
        }catch(e){ console.warn("Sauvegarde des offres impossible :", e); }
    }

    return ajoutees;

}

async function rechercherViaWorker(texteSaisi, groupes, numero){

    let cle = normaliserTexte(texteSaisi);
    let jobs = null;
    let erreur = null;

    let enCache = cacheRechercheWorker.get(cle);

    if(enCache && (Date.now() - enCache.date) < DUREE_CACHE_RECHERCHE_MS){
        jobs = enCache.jobs;
    } else {
        try{
            let variantes = [...new Set(groupes.flat())].slice(0, 12).join(",");
            let controleur = new AbortController();
            let delai = setTimeout(() => controleur.abort(), 25000);
            let reponse = await fetch(
                URL_WORKER_API + "/api/jobs?q=" + encodeURIComponent(texteSaisi) +
                "&variantes=" + encodeURIComponent(variantes),
                { signal: controleur.signal }
            );
            clearTimeout(delai);
            if(!reponse.ok) throw new Error("HTTP " + reponse.status);
            let data = await reponse.json();
            jobs = data.jobs || [];
            cacheRechercheWorker.set(cle, { date: Date.now(), jobs: jobs });
        }catch(e){
            erreur = e;
            console.error("Erreur recherche via le Worker :", e);
        }
    }

    // L'utilisateur a retapé autre chose entre-temps : on ignore ce résultat.
    if(numero !== numeroRechercheWorker) return;

    if(erreur){
        afficherResultatsRecherche(texteSaisi, groupes,
            "⚠️ Le Worker n'a pas répondu : résultats limités aux offres déjà chargées.");
        return;
    }

    let correspondantes = classerOffresRecherche(jobs, groupes, false).affiches;
    let nouvelles = ajouterOffresRecherche(correspondantes);

    afficherResultatsRecherche(texteSaisi, groupes,
        nouvelles > 0
            ? `✅ ${nouvelles} offre(s) de plus trouvée(s) sur les sources.`
            : "✅ Recherche élargie terminée sur toutes les sources.");

}

function filtrerRechercheOffres(texteSaisi){

    let zone = document.getElementById("offresRecherche");

    if(!zone) return;

    clearTimeout(minuterieRechercheWorker);
    numeroRechercheWorker++;

    let groupes = analyserRequete(texteSaisi);

    if(groupes.length === 0){
        zone.innerHTML = "";
        return;
    }

    let rechercheWorker = !!URL_WORKER_API && normaliserTexte(texteSaisi).length >= 3;

    // 1) Résultats immédiats parmi les offres déjà chargées
    afficherResultatsRecherche(texteSaisi, groupes,
        rechercheWorker ? "🔎 Recherche élargie sur toutes les sources en cours…" : "", rechercheWorker);

    // 2) Recherche élargie via le Worker (après une courte pause de frappe)
    if(rechercheWorker){
        let numero = numeroRechercheWorker;
        minuterieRechercheWorker = setTimeout(
            () => rechercherViaWorker(texteSaisi, groupes, numero), 700);
    }

}

//////////////////////////////////////////////////////
// 📋 CHOIX ET PREPARATION D'UNE OFFRE
//////////////////////////////////////////////////////

function choisirOffre(id){


let offre = offres.find(
o => o.id === id
);


if(!offre){

alert("Offre introuvable.");

return;

}



// 📖 Mieux vaut lire l'offre avant de préparer les documents
if(!offreEstLue(offre)){
    if(confirm("📖 Vous n'avez pas encore lu cette offre.\n\nOK = lire l'offre d'abord (recommandé)\nAnnuler = préparer la candidature quand même")){
        lireOffre(id);
        return;
    }
}

// ↩ Le bouton Retour ramènera sur cette offre
memoriserRetourOffre(id, false);
try{ history.pushState({ vue:"preparation", offre:id }, ""); }catch(e){}

localStorage.setItem(
"offreSelectionnee",
JSON.stringify(offre)
);



document.getElementById("messageAssistant").innerHTML =

"🤖 Vous avez choisi : " 
+ offre.metier 
+ " chez "
+ offre.entreprise
+ "<br><br>Je prépare votre candidature...";



preparerCandidature(offre);



}



function preparerCandidature(offre){

let candidatures =
JSON.parse(
localStorage.getItem("candidatures")
) || [];



let existe =
candidatures.some(
c => c.id === offre.id
);



if(!existe){


candidatures.push({

id:offre.id,

metier:offre.metier,

entreprise:offre.entreprise,

date:new Date().toLocaleString(),

statut:"Préparée",

archivee:false

});


localStorage.setItem(
"candidatures",
JSON.stringify(candidatures)
);


}



afficherCandidatures();



verifierDocumentsCandidature(offre);



}
//////////////////////////////////////////////////////
// 📂 VERIFICATION DES DOCUMENTS
//////////////////////////////////////////////////////

function verifierDocumentsCandidature(offre){

    let documents =
    JSON.parse(
        localStorage.getItem("documents")
    ) || [];


    let manquants = [];


    for(let demande of offre.documents){

        if(demande === "Lettre de motivation"){
            continue;
        }

        // Le CV est toujours régénéré et affiché dans le flux de
        // candidature, même s'il en existe déjà un dans "Mes documents" :
        // sinon on passait directement à la lettre sans montrer le CV.
        if(demande === "CV"){
            manquants.push("CV");
            continue;
        }

        let trouve = documents.some(
            doc => doc.type === demande
        );

        if(!trouve){
            manquants.push(demande);
        }

    }


    // Le CV est généré automatiquement s'il manque
    if(manquants.includes("CV")){

        manquants = manquants.filter(d => d !== "CV");

        // S'il manque d'autres documents (diplôme, attestation...), on les
        // réclame d'abord ; sinon on garde l'offre en attente et on laisse
        // l'utilisateur voir/traduire son CV avant de continuer.
        if(manquants.length > 0){
            genererCVAutomatique(null, true);
            demanderDocumentsManquants(offre, manquants);
            return;
        }

        offreEnAttenteLettre = offre;
        genererCVAutomatique(null, true);

        signalerSection(
            "assistant",
            "Votre CV a été généré ci-dessus. Vous pouvez le traduire, puis appuyez sur \"Continuer vers la lettre de motivation\"."
        );

        return;

    }


    // S'il manque d'autres documents (diplôme, attestation...), on les réclame
    if(manquants.length > 0){

        demanderDocumentsManquants(offre, manquants);

        return;

    }


    document.getElementById("messageAssistant").innerHTML =
    "✅ Tous les documents nécessaires sont réunis.<br><br>🤖 Génération de la lettre de motivation...";

    genererLettre(offre);

    afficherApprobationCandidature(offre);

}
//////////////////////////////////////////////////////
// 📎 RECLAMATION DES DOCUMENTS MANQUANTS
//////////////////////////////////////////////////////

function demanderDocumentsManquants(offre, manquants){

    offreEnCours = offre;
    documentsManquants = manquants;

    afficherProchainDocumentManquant();

}



function afficherProchainDocumentManquant(){

    if(documentsManquants.length === 0){

        verifierDocumentsCandidature(offreEnCours);

        return;

    }


    let doc = documentsManquants[0];


    document.getElementById("messageAssistant").innerHTML =
    "⚠️ Il manque un document pour cette candidature : <b>" + doc + "</b>." +
    "<br><br>Merci de l'ajouter pour continuer.";


    document.getElementById("actionsAssistant").innerHTML = `

    <input type="file" id="fichierManquant" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png">

    <button onclick="ajouterDocumentManquant('${doc}')">
    ➕ Ajouter ce document
    </button>

    `;

    afficherOnglet("assistant");

}



//////////////////////////////////////////////////////
// ➕ AJOUT LIBRE D'UN DOCUMENT PERSONNEL (onglet Mes documents)
//
// Permet d'ajouter à l'avance des documents administratifs (certificats,
// casier judiciaire, photos...) sans attendre qu'une offre les réclame.
//////////////////////////////////////////////////////

const MAX_PHOTOS_IDENTITE = 4;

function ajouterDocumentPersonnel(){

    let type = document.getElementById("typeDocumentAjout").value;
    let input = document.getElementById("fichierDocumentAjout");
    let fichier = input.files[0];

    if(!fichier){
        alert("Veuillez sélectionner un fichier avant de continuer.");
        return;
    }

    let documents =
    JSON.parse(localStorage.getItem("documents")) || [];

    if(type === "Photo d'identité"){

        let nbPhotos = documents.filter(d => d.type === "Photo d'identité").length;

        if(nbPhotos >= MAX_PHOTOS_IDENTITE){
            alert("Vous avez déjà " + MAX_PHOTOS_IDENTITE + " photos d'identité. Supprimez-en une avant d'en ajouter une nouvelle.");
            return;
        }

    }

    let lecteur = new FileReader();

    lecteur.onload = function(e){

        let documentsActuels =
        JSON.parse(localStorage.getItem("documents")) || [];

        documentsActuels.push({
            nom: fichier.name,
            type: type,
            contenu: e.target.result,
            date: new Date().toLocaleString()
        });

        localStorage.setItem("documents", JSON.stringify(documentsActuels));

        afficherDocuments();

        ajouterNotificationUnique("📎 Document ajouté : " + type, "documents");

        input.value = "";

    };

    lecteur.readAsDataURL(fichier);

}

function ajouterDocumentManquant(type){

    let input = document.getElementById("fichierManquant");
    let fichier = input.files[0];


    if(!fichier){
        alert("Veuillez sélectionner un fichier avant de continuer.");
        return;
    }


    let lecteur = new FileReader();

    lecteur.onload = function(e){

        let documents =
        JSON.parse(localStorage.getItem("documents")) || [];

        documents.push({
            nom: fichier.name,
            type: type,
            contenu: e.target.result,
            date: new Date().toLocaleString()
        });

        localStorage.setItem("documents", JSON.stringify(documents));

        afficherDocuments();

        ajouterNotificationUnique("📎 Document ajouté : " + type, "documents");

        documentsManquants.shift();

        afficherProchainDocumentManquant();

    };

    lecteur.readAsDataURL(fichier);

}
//////////////////////////////////////////////////////
// 📋 AFFICHER LES CANDIDATURES
//////////////////////////////////////////////////////

function afficherCandidatures(){

let zone = document.getElementById("listeCandidatures");


let candidatures =
JSON.parse(localStorage.getItem("candidatures")) || [];


if(candidatures.length === 0){

zone.innerHTML = "Aucune candidature.";

return;

}


let actives = candidatures.filter(c => !c.archivee);
let archivees = candidatures.filter(c => c.archivee);


let html = "";


if(actives.length === 0){

html += "Aucune candidature active.";

}else{

actives.forEach(c => {

html += `

<div class="candidature">

<b>${c.metier}</b><br>

🏢 ${c.entreprise}<br>

📅 Préparée le : ${c.date}<br>

📌 Statut : ${c.statut}

${c.dateEnvoi ? "<br>📨 Envoyée le : " + c.dateEnvoi : ""}

<br><button onclick="archiverCandidature(${c.id})">📦 Archiver</button>

</div>

`;

});

}


if(archivees.length > 0){

html += `

<details class="apercu-document">
<summary>📦 Candidatures archivées (${archivees.length})</summary>

`;

archivees.forEach(c => {

html += `

<div class="candidature">

<b>${c.metier}</b><br>

🏢 ${c.entreprise}<br>

📅 Préparée le : ${c.date}<br>

📌 Statut : ${c.statut}

${c.dateEnvoi ? "<br>📨 Envoyée le : " + c.dateEnvoi : ""}

<br><button onclick="desarchiverCandidature(${c.id})">♻️ Désarchiver</button>

</div>

`;

});

html += `</details>`;

}


zone.innerHTML = html;

}



function archiverCandidature(id){

let candidatures =
JSON.parse(localStorage.getItem("candidatures")) || [];

candidatures = candidatures.map(c => {

if(c.id === id){
c.archivee = true;
}

return c;

});

localStorage.setItem("candidatures", JSON.stringify(candidatures));

afficherCandidatures();

}



function desarchiverCandidature(id){

let candidatures =
JSON.parse(localStorage.getItem("candidatures")) || [];

candidatures = candidatures.map(c => {

if(c.id === id){
c.archivee = false;
}

return c;

});

localStorage.setItem("candidatures", JSON.stringify(candidatures));

afficherCandidatures();

}
//////////////////////////////////////////////////////
// 🌐 TRADUCTION DES DOCUMENTS (CV / Lettre) — EN / ES / ZH
//
// La traduction passe par le Worker Cloudflare (route /api/translate),
// qui appelle une API de traduction gratuite côté serveur (pas de clé,
// pas de souci CORS). Si le Worker n'est pas joignable, on retombe
// simplement sur le texte français d'origine plutôt que de bloquer.
//////////////////////////////////////////////////////

const LANGUES_DISPONIBLES = [
    { code:"fr", libelle:"🇫🇷 Français" },
    { code:"en", libelle:"🇬🇧 English" },
    { code:"es", libelle:"🇪🇸 Español" },
    { code:"zh", libelle:"🇨🇳 中文" }
];

async function traduireTextes(liste, langue, silencieux){

    if(langue === "fr" || !URL_WORKER_API){
        return liste;
    }

    try{

        let reponse = await fetch(URL_WORKER_API + "/api/translate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ textes: liste, langue: langue })
        });

        let data = await reponse.json().catch(() => null);

        if(!reponse.ok){
            let detail = data && data.erreur ? data.erreur : ("HTTP " + reponse.status);
            throw new Error(detail);
        }

        if(!data){
            throw new Error("Réponse du serveur illisible (pas du JSON valide)");
        }

        if(data.erreur){
            throw new Error(data.erreur);
        }

        return (data.traductions && data.traductions.length === liste.length) ?
        data.traductions : liste;

    }catch(erreur){

        console.error("Erreur de traduction :", erreur);
        journaliser("traduction", false, "Échec : " + String(erreur && erreur.message || erreur).slice(0, 150));
        if(!silencieux){
            assistantDit("🌐 La traduction n'a pas pu se faire : les services de traduction gratuits sont souvent saturés. Le document reste en français ; réessayez dans quelques minutes.");
        }
        if(!silencieux){
            alert("⚠️ La traduction n'a pas pu être effectuée.\n\nDétail technique : " + erreur.message + "\n\nLe document reste affiché en français.");
        }
        return liste;

    }

}

// Génère la barre de boutons de langue. `gabaritAppel` doit contenir le
// texte "LANGUE" à l'endroit où le code de langue doit être injecté,
// ex : "genererCVAutomatique('LANGUE')".
function genererBoutonsLangue(gabaritAppel, langueActive){

    return `
    <div class="boutons-langue">
    ${LANGUES_DISPONIBLES.map(l => `
        <button
        class="${l.code === langueActive ? 'langue-active' : ''}"
        onclick="${gabaritAppel.replace('LANGUE', l.code)}">
        ${l.libelle}
        </button>
    `).join("")}
    </div>
    `;

}

//////////////////////////////////////////////////////
// 📝 GENERATION LETTRE DE MOTIVATION
//////////////////////////////////////////////////////

// Mémorise la dernière offre pour laquelle une lettre a été générée, afin
// de pouvoir la re-générer dans une autre langue depuis les boutons de
// traduction (qui ne peuvent passer que des valeurs simples en onclick).
let derniereOffreLettre = null;

// Mémorise l'offre en attente pendant que l'utilisateur consulte/traduit
// son CV, avant de passer à la génération de la lettre de motivation.
let offreEnAttenteLettre = null;

// Étape 2 du flux automatique : appelée quand l'utilisateur clique sur
// "Continuer vers la lettre de motivation" après avoir eu le temps de
// voir/traduire son CV (au lieu d'enchaîner immédiatement, ce qui
// écrasait l'affichage du CV avant que l'utilisateur ait pu le voir).
function continuerVersLettre(){

    if(!offreEnAttenteLettre){
        return;
    }

    let offre = offreEnAttenteLettre;
    offreEnAttenteLettre = null;

    document.getElementById("messageAssistant").innerHTML =
    "✅ Tous les documents nécessaires sont réunis.<br><br>🤖 Génération de la lettre de motivation...";

    genererLettre(offre);

    afficherApprobationCandidature(offre);

}

const LIBELLES_LETTRE = {
    fr: { titre:"📝 Lettre de motivation", attention:"À l'attention du service recrutement", objet:"Objet : Candidature au poste de", nonRenseigne:"Non renseigné" },
    en: { titre:"📝 Cover Letter", attention:"Attn: Recruitment Department", objet:"Subject: Application for the position of", nonRenseigne:"Not provided" },
    es: { titre:"📝 Carta de presentación", attention:"A la atención del departamento de selección", objet:"Asunto: Candidatura para el puesto de", nonRenseigne:"No especificado" },
    zh: { titre:"📝 求职信", attention:"致招聘部门", objet:"主题：应聘", nonRenseigne:"未填写" }
};

async function genererLettre(offre, langue){

langue = langue || "fr";
derniereOffreLettre = offre;

let profil =
JSON.parse(localStorage.getItem("profil"));



if(!profil){

alert("Profil introuvable");

return;

}


let libelles = LIBELLES_LETTRE[langue] || LIBELLES_LETTRE.fr;

let dateAujourdhui = new Date().toLocaleDateString(
    langue === "fr" ? "fr-FR" : langue === "es" ? "es-ES" : langue === "zh" ? "zh-CN" : "en-US",
    { day: "numeric", month: "long", year: "numeric" }
);

let lieuOffre = offre.lieu || profil.ville;

// Les paragraphes en français sont toujours générés d'abord (base fiable,
// sans dépendance réseau), puis envoyés à la traduction si une langue
// autre que le français est demandée.
let paragraphesFr = [
    "Madame, Monsieur,",
    `C'est avec un vif intérêt que je vous soumets ma candidature pour le poste de ${offre.metier} au sein de ${offre.entreprise}. Votre entreprise occupe une place reconnue dans son secteur, et je suis convaincu(e) que mon profil correspond aux compétences que vous recherchez pour ce poste.`,
    `Ma formation en ${profil.formation} m'a permis d'acquérir des bases solides, que j'ai pu consolider grâce à mon expérience : ${profil.experience}. Je maîtrise notamment ${profil.competence}, des compétences que je saurais mettre à profit pour contribuer efficacement aux objectifs de votre équipe.`,
    `Rigoureux(se), motivé(e) et animé(e) par la volonté constante de progresser, je souhaite aujourd'hui mettre mon énergie et mon sérieux au service d'un projet professionnel stimulant au sein de votre structure. Je serais heureux(se) de pouvoir vous exposer plus en détail ma motivation lors d'un entretien.`,
    "Je vous remercie de l'attention que vous porterez à ma candidature et reste à votre disposition pour toute information complémentaire.",
    "Dans l'attente d'un retour de votre part, je vous prie d'agréer, Madame, Monsieur, l'expression de mes salutations distinguées."
];

let paragraphes = paragraphesFr;

if(langue !== "fr"){

    document.getElementById("contenuDocument").innerHTML =
    `<p>🌐 Traduction de la lettre en cours...</p>`;

    paragraphes = await traduireTextes(paragraphesFr, langue);

}

let lettre = `

<h2>${libelles.titre}</h2>

<p>
<strong>${profil.nom}</strong><br>
${profil.ville}<br>
📧 ${profil.email || libelles.nonRenseigne} &nbsp;|&nbsp; 📞 ${profil.contact || libelles.nonRenseigne}
</p>

<p style="text-align:right;">${lieuOffre}, ${dateAujourdhui}</p>

<p>
${libelles.attention}<br>
<strong>${offre.entreprise}</strong>
</p>

<p>
<strong>${libelles.objet} ${offre.metier}</strong>
</p>

<p>${paragraphes[0]}</p>

<p>${paragraphes[1]}</p>

<p>${paragraphes[2]}</p>

<p>${paragraphes[3]}</p>

<p>${paragraphes[4]}</p>

<p>${paragraphes[5]}</p>

<p style="margin-top:20px;">
${profil.nom}
</p>

`;



// On enregistre la lettre comme document téléchargeable
let documentsExistants =
JSON.parse(localStorage.getItem("documents")) || [];

documentsExistants = documentsExistants.filter(
d => !(d.type === "Lettre de motivation" && d.offreId === offre.id)
);

documentsExistants.push({
nom: "Lettre_" + offre.entreprise,
type: "Lettre de motivation",
contenu: lettre,
offreId: offre.id,
date: new Date().toLocaleString()
});

localStorage.setItem("documents", JSON.stringify(documentsExistants));

afficherDocuments();


document.getElementById("contenuDocument").innerHTML = `

<div id="zoneDocumentActif" data-nom="Lettre_${offre.entreprise}">${lettre}</div>

<div id="boutonsDocumentActif">
<button onclick="telechargerDocumentHTML('Lettre_${offre.entreprise}')">
⬇️ Télécharger la lettre
</button>
<button onclick="modifierDocumentActif()">
✏️ Modifier avant envoi
</button>
${genererBoutonsLangue("genererLettre(derniereOffreLettre,'LANGUE')", langue)}
</div>

`;


ajouterNotificationUnique(
    "📝 Votre lettre de motivation pour " + offre.entreprise + " a été générée.",
    "documents"
);


signalerSection(
    "assistant",
    "Votre lettre de motivation a été générée ci-dessus. Vérifiez-la, puis approuvez l'envoi ci-dessous (elle reste aussi disponible dans 📂 Mes documents)."
);


}
//////////////////////////////////////////////////////
// ✅ APPROBATION ET ENVOI DE LA CANDIDATURE
//////////////////////////////////////////////////////

function afficherApprobationCandidature(offre){

    document.getElementById("messageAssistant").innerHTML =

    "📋 Votre candidature pour <b>" + offre.metier + "</b> chez <b>" + offre.entreprise + "</b> est prête." +
    "<br>Vérifiez la lettre ci-dessus (bouton ✏️ Modifier avant envoi si besoin), puis approuvez l'envoi.";


    document.getElementById("actionsAssistant").innerHTML = `

    <button onclick="envoyerCandidature(${offre.id})">
    ✅ Approuver et envoyer
    </button>

    <button onclick="annulerEnvoiCandidature()">
    ❌ Annuler
    </button>

    `;

}



//////////////////////////////////////////////////////
// ✏️ MODIFICATION DU CV / LETTRE AVANT ENVOI
//
// Rend éditable la zone du document actuellement affiché (CV ou lettre)
// dans #contenuDocument, avant l'approbation finale de la candidature.
// En cas d'enregistrement, la version modifiée est aussi sauvegardée
// dans localStorage("documents") pour que le PDF téléchargé/envoyé en
// pièce jointe reflète bien les modifications.
//////////////////////////////////////////////////////

let contenuOriginalDocumentActif = null;

function modifierDocumentActif(){

    let zone = document.getElementById("zoneDocumentActif");

    if(!zone) return;

    contenuOriginalDocumentActif = zone.innerHTML;

    zone.contentEditable = "true";
    zone.style.border = "2px dashed #1565C0";
    zone.style.padding = "10px";
    zone.style.background = "#fffbe6";
    zone.focus();

    document.getElementById("boutonsDocumentActif").innerHTML = `

    <button onclick="enregistrerDocumentActif()">
    💾 Enregistrer les modifications
    </button>

    <button onclick="annulerModificationDocumentActif()">
    ❌ Annuler la modification
    </button>

    `;

}



function annulerModificationDocumentActif(){

    let zone = document.getElementById("zoneDocumentActif");

    if(!zone) return;

    zone.innerHTML = contenuOriginalDocumentActif;
    zone.contentEditable = "false";
    zone.style.border = "";
    zone.style.padding = "";
    zone.style.background = "";

    restaurerBoutonsDocumentActif(zone.dataset.nom);

}



function enregistrerDocumentActif(){

    let zone = document.getElementById("zoneDocumentActif");

    if(!zone) return;

    let nom = zone.dataset.nom;
    let nouveauContenu = zone.innerHTML;

    let documents =
    JSON.parse(localStorage.getItem("documents")) || [];

    documents = documents.map(d => {

        if(d.nom === nom){
            d.contenu = nouveauContenu;
        }

        return d;

    });

    localStorage.setItem("documents", JSON.stringify(documents));

    zone.contentEditable = "false";
    zone.style.border = "";
    zone.style.padding = "";
    zone.style.background = "";

    restaurerBoutonsDocumentActif(nom);

    afficherDocuments();

    alert("✅ Modifications enregistrées. Le document mis à jour sera utilisé pour le téléchargement et l'envoi.");

}



function restaurerBoutonsDocumentActif(nom){

    document.getElementById("boutonsDocumentActif").innerHTML = `

    <button onclick="telechargerDocumentHTML('${nom}')">
    ⬇️ Télécharger
    </button>

    <button onclick="modifierDocumentActif()">
    ✏️ Modifier avant envoi
    </button>

    `;

}



function annulerEnvoiCandidature(){

    document.getElementById("messageAssistant").innerHTML =
    "❌ Envoi annulé. Vous pouvez relancer l'assistant quand vous serez prêt.";


    document.getElementById("actionsAssistant").innerHTML = `

    <button onclick="assistantIA()">
    🚀 Relancer l'assistant IA
    </button>

    `;

}



//////////////////////////////////////////////////////
// 📧 ENVOI RÉEL D'EMAIL AVEC PIÈCES JOINTES (via Apps Script)
// Convertit les documents en base64 en mémoire, sans déclencher
// de téléchargement local, pour un envoi automatique complet.
//////////////////////////////////////////////////////

function documentEnBase64(doc){

    return new Promise((resolve, reject) => {

        if(doc.contenu && doc.contenu.startsWith("data:")){

            // Fichier déjà en base64 (document uploadé par l'utilisateur)
            let separateur = doc.contenu.indexOf(",");
            let entete = doc.contenu.slice(0, separateur);
            let base64 = doc.contenu.slice(separateur + 1);
            let correspondance = entete.match(/data:(.*);base64/);
            let type = correspondance ? correspondance[1] : "application/octet-stream";

            resolve({ nom: doc.nom, base64: base64, type: type });

        }else{

            // Document généré par l'assistant (CV, lettre) : conversion en PDF en mémoire
            let { overlay, zone } = creerZoneCapture(doc.contenu);

            // Sécurité : attendre que les images (ex: photo de profil sur le CV)
            // soient chargées avant la capture, sinon zone vide possible.
            let attentesImages = Array.from(zone.querySelectorAll("img")).map(img => {
                if(img.complete) return Promise.resolve();
                return new Promise(res => {
                    img.onload = res;
                    img.onerror = res;
                });
            });

            Promise.all(attentesImages).then(() => {

            let options = {
                margin: 10,
                image: { type: "jpeg", quality: 0.98 },
                html2canvas: {
                    scale: 2,
                    useCORS: true,
                    scrollX: 0,
                    scrollY: 0
                },
                jsPDF: { unit: "mm", format: "a4", orientation: "portrait" }
            };

            html2pdf()
                .set(options)
                .from(zone)
                .outputPdf("datauristring")
                .then((dataUri) => {
                    nettoyerZoneCapture(overlay, zone);
                    let base64 = dataUri.split(",")[1];
                    resolve({ nom: doc.nom + ".pdf", base64: base64, type: "application/pdf" });
                })
                .catch((erreur) => {
                    nettoyerZoneCapture(overlay, zone);
                    reject(erreur);
                });

            });

        }

    });

}



// Rassemble en base64 tous les documents requis par l'offre, sans les
// télécharger localement (utilisé pour l'envoi automatique par email).
async function collecterDocumentsBase64(offre){

    let documents =
    JSON.parse(localStorage.getItem("documents")) || [];

    let pieces = [];

    for(let typeDemande of offre.documents){

        let doc;

        if(typeDemande === "Lettre de motivation"){
            doc = documents.find(
                d => d.type === "Lettre de motivation" && d.offreId === offre.id
            );
        }else{
            doc = documents.find(d => d.type === typeDemande);
        }

        if(doc){
            let piece = await documentEnBase64(doc);
            pieces.push(piece);
        }

    }

    return pieces;

}



// Rassemble les documents requis par l'offre et les télécharge un par un
// (CV/lettre générés en PDF, documents uploadés tels quels), puis appelle
// callback() une fois que tout est prêt à être joint/envoyé manuellement.
function telechargerDocumentsRequis(offre, callback){

    let documents =
    JSON.parse(localStorage.getItem("documents")) || [];

    let aTelecharger = [];

    offre.documents.forEach(typeDemande => {

        let doc;

        if(typeDemande === "Lettre de motivation"){
            doc = documents.find(
                d => d.type === "Lettre de motivation" && d.offreId === offre.id
            );
        }else{
            doc = documents.find(d => d.type === typeDemande);
        }

        if(doc){
            aTelecharger.push(doc);
        }

    });

    let index = 0;

    function telechargerSuivant(){

        if(index >= aTelecharger.length){
            callback(aTelecharger);
            return;
        }

        let doc = aTelecharger[index];
        index++;

        if(doc.contenu && doc.contenu.startsWith("data:")){

            // Fichier réel déjà uploadé par l'utilisateur : téléchargement direct
            let lien = document.createElement("a");
            lien.href = doc.contenu;
            lien.download = doc.nom;
            document.body.appendChild(lien);
            lien.click();
            document.body.removeChild(lien);

            // Petit délai pour laisser le navigateur traiter le téléchargement
            // avant de déclencher le suivant.
            setTimeout(telechargerSuivant, 600);

        }else{

            // Document généré par l'assistant (CV, lettre) : conversion en PDF
            telechargerDocumentHTML(doc.nom, telechargerSuivant);

        }

    }

    telechargerSuivant();

}



function envoyerCandidature(id){

    let offre = offres.find(o => o.id === id);

    if(!offre){
        alert("Offre introuvable.");
        return;
    }


    let zoneActiveEnvoi = document.getElementById("zoneDocumentActif");

    let texteLettre = zoneActiveEnvoi ?
    zoneActiveEnvoi.innerText :
    document.getElementById("contenuDocument").innerText;


    // ✅ Envoi automatique réel (email + pièces jointes), en priorité via
    // le Worker unifié (/api/apply, MailChannels), sinon via Google Apps
    // Script s'il est configuré.
    let urlEnvoi = URL_WORKER_API ? (URL_WORKER_API + "/api/apply") :
                   (URL_APPS_SCRIPT_EMAIL || "");

    if(offre.mode === "email" && urlEnvoi !== ""){

        document.getElementById("messageAssistant").innerHTML =
        "📤 Envoi de votre candidature en cours (avec pièces jointes)...";

        document.getElementById("actionsAssistant").innerHTML = "";

        collecterDocumentsBase64(offre)
            .then((pieces) => {

                return fetch(urlEnvoi, {
                    method: "POST",
                    headers: { "Content-Type": "text/plain;charset=utf-8" },
                    body: JSON.stringify({
                        destinataire: offre.contact,
                        sujet: "Candidature - " + offre.metier,
                        corps: texteLettre,
                        pieces: pieces
                    })
                });

            })
            .then(reponse => reponse.json())
            .then(resultat => {

                if(resultat.succes){

                    finaliserCandidature(
                        offre,
                        "📧 Votre candidature a été envoyée automatiquement par email à " + offre.contact + ", avec les documents (" + offre.documents.join(", ") + ") en pièces jointes."
                    );

                }else{

                    console.error("Échec de l'envoi :", resultat.erreur);
                    alert("L'envoi automatique a échoué (" + (resultat.erreur || "erreur inconnue") + "). On bascule sur la méthode de secours (mailto).");
                    envoyerCandidatureSecours(offre, texteLettre);

                }

            })
            .catch((erreur) => {

                console.error("Erreur réseau lors de l'envoi :", erreur);
                alert("Impossible de contacter le service d'envoi. On bascule sur la méthode de secours (mailto).");
                envoyerCandidatureSecours(offre, texteLettre);

            });

        return;

    }


    // 🔁 Méthode de secours : mailto (email) ou téléchargement + ouverture du site
    envoyerCandidatureSecours(offre, texteLettre);

}



// Méthode de secours : télécharge les documents localement puis ouvre
// mailto: (email) ou le site de l'entreprise (site), sans envoi automatique.
function envoyerCandidatureSecours(offre, texteLettre){

    document.getElementById("messageAssistant").innerHTML =
    "📥 Préparation des documents (" + offre.documents.join(", ") + ")...";

    document.getElementById("actionsAssistant").innerHTML = "";

    telechargerDocumentsRequis(offre, () => {

        if(offre.mode === "email"){

            let sujet = encodeURIComponent(
                "Candidature - " + offre.metier
            );

            let corps = encodeURIComponent(
                texteLettre +
                "\n\n---\n📎 Documents à joindre : " + offre.documents.join(", ") +
                "\n(Ils viennent d'être téléchargés sur votre appareil, dans le dossier Téléchargements.)"
            );

            window.location.href =
            "mailto:" + offre.contact + "?subject=" + sujet + "&body=" + corps;

        }else if(offre.mode === "site"){

            window.open(offre.contact, "_blank");

        }

        let indicationEnvoi;

        if(offre.mode === "email"){

            indicationEnvoi = "📧 Votre messagerie s'est ouverte avec le message pré-rempli. Les documents (" + offre.documents.join(", ") + ") ont été téléchargés : pensez à les joindre manuellement avant l'envoi (un mailto ne peut pas les joindre automatiquement).";

        }else{

            // Trois cas de figure selon le type de lien "contact" :
            // 1. Permalien direct vers l'annonce ou résultats filtrés sur le
            //    site source ("/offre-emploi-guinee/", "/recherche-jobs-guinee/")
            // 2. Recherche Google restreinte au site (site:...) : l'utilisateur
            //    atterrit sur des résultats de recherche externes, pas sur le
            //    site lui-même — le message doit refléter ça.
            // 3. Lien générique vers la page d'accueil d'un site : on doit
            //    donner les mots-clés exacts à utiliser dans SA recherche interne.
            let lienDirect = offre.contact && (
                offre.contact.includes("/offre-emploi-guinee/") ||
                offre.contact.includes("/recherche-jobs-guinee/")
            );

            let rechercheGoogle = offre.contact && offre.contact.includes("google.com/search");

            let avertissementFraicheur = "";
            if(offre.dateRepere){
                let joursDepuisRepere = Math.floor(
                    (Date.now() - new Date(offre.dateRepere).getTime()) / (24*60*60*1000)
                );
                if(joursDepuisRepere > 7){
                    avertissementFraicheur =
                    "<br>⚠️ Cette annonce a été repérée il y a " + joursDepuisRepere + " jours : elle est peut-être déjà pourvue ou retirée. Si vous ne la trouvez plus, regardez les offres similaires les plus récentes sur le même site.";
                }
            }

            if(lienDirect){

                indicationEnvoi =
                "🌐 Le site s'est ouvert directement sur l'annonce (ou sur les résultats filtrés pour ce type de poste)." +
                "<br>1️⃣ Repérez l'offre <b>" + offre.metier + "</b> chez <b>" + offre.entreprise + "</b>" +
                "<br>2️⃣ Cliquez sur \"Postuler\" / \"Apply\" et déposez les documents déjà téléchargés (" + offre.documents.join(", ") + ")" +
                avertissementFraicheur;

            }else if(rechercheGoogle){

                indicationEnvoi =
                "🔎 Une page de résultats Google s'est ouverte, déjà filtrée pour retrouver cette annonce précise (plus fiable que la recherche interne du site, qui fonctionne mal)." +
                "<br>1️⃣ Cliquez sur le résultat correspondant à <b>" + offre.metier + "</b> chez <b>" + offre.entreprise + "</b>" +
                "<br>2️⃣ Sur la page de l'annonce, cliquez sur \"Postuler\" / \"Apply\" et déposez les documents déjà téléchargés (" + offre.documents.join(", ") + ")" +
                avertissementFraicheur +
                "<br><br>💡 Si aucun résultat ne correspond exactement, l'annonce a probablement été retirée entre-temps — les résultats Google montreront alors des offres similaires plus récentes du même site.";

            }else{

                indicationEnvoi =
                "🌐 Le site s'est ouvert dans un nouvel onglet. Comme cette offre ne se fait pas par email, voici comment retrouver l'annonce et postuler :" +
                "<br>1️⃣ Utilisez la barre de recherche du site avec exactement ces mots-clés : <b>" + offre.metier + "</b>" + (offre.entreprise ? " (ou l'entreprise : <b>" + offre.entreprise + "</b>)" : "") +
                "<br>2️⃣ Repérez l'annonce correspondant à <b>" + (offre.lieu || "votre région") + "</b>" +
                "<br>3️⃣ Cliquez sur le bouton \"Postuler\" / \"Apply\" de l'annonce et déposez les documents déjà téléchargés (" + offre.documents.join(", ") + ")" +
                avertissementFraicheur +
                "<br><br>💡 Si vous ne retrouvez pas exactement cette annonce, le site reste une bonne source pour repérer des offres similaires dans le même domaine.";

            }

        }

        finaliserCandidature(offre, indicationEnvoi);

    });

}



// Met à jour le statut de la candidature, les notifications et le message
// final — commun aux deux méthodes d'envoi (automatique et secours).
function finaliserCandidature(offre, indicationEnvoi){

    let candidatures =
    JSON.parse(localStorage.getItem("candidatures")) || [];

    candidatures = candidatures.map(c => {

        if(c.id === offre.id){
            c.statut = "Envoyée";
            c.dateEnvoi = new Date().toLocaleString();
        }

        return c;

    });

    localStorage.setItem("candidatures", JSON.stringify(candidatures));

    afficherCandidatures();


    ajouterNotificationUnique(
        "📨 Candidature envoyée pour " + offre.metier + " chez " + offre.entreprise,
        "candidatures"
    );


    document.getElementById("messageAssistant").innerHTML =

    "🎉 Votre candidature pour <b>" + offre.metier + "</b> chez <b>" + offre.entreprise + "</b> est prête !<br><br>" + indicationEnvoi;


    document.getElementById("actionsAssistant").innerHTML = `

    <button onclick="assistantIA()">
    🚀 Chercher une autre offre
    </button>

    `;


    signalerSection(
        "candidatures",
        "Suivi mis à jour : rendez-vous dans la section 📋 Mes candidatures pour voir le statut."
    );

}
//////////////////////////////////////////////////////
// 🌍 LANGUES ET LOISIRS
//////////////////////////////////////////////////////

function demanderLangues(){

    document.getElementById("messageAssistant").innerHTML =
    "🌍 Quelles langues parlez-vous ?";


    document.getElementById("actionsAssistant").innerHTML = `

    <input id="reponseIA" placeholder="Exemple : Français, Anglais">

    <button onclick="enregistrerLangues()">
    Continuer ➡️
    </button>

    `;

}



function enregistrerLangues(){

    let langues =
    document.getElementById("reponseIA").value;


    if(langues===""){
        langues = "Non renseigné";
    }


    localStorage.setItem(
    "languesTemp",
    langues
    );


    document.getElementById("messageAssistant").innerHTML =
    "🎨 Quels sont vos loisirs ou centres d'intérêt ?";


    document.getElementById("actionsAssistant").innerHTML = `

    <input id="reponseIA" placeholder="Exemple : Football, lecture, informatique">

    <button onclick="enregistrerLoisirs()">
    Continuer ➡️
    </button>

    `;

}



function enregistrerLoisirs(){

    let loisirs =
    document.getElementById("reponseIA").value;


    if(loisirs===""){
        loisirs = "Non renseigné";
    }


    localStorage.setItem(
    "loisirsTemp",
    loisirs
    );


    demanderPhotoProfil();

}



// Étape optionnelle : proposer une photo de profil, avec consentement
// explicite pour son affichage sur le CV. L'utilisateur peut passer
// cette étape sans bloquer la création du profil.
function demanderPhotoProfil(){

    document.getElementById("messageAssistant").innerHTML =
    "📷 Souhaitez-vous ajouter une photo de profil ? (facultatif)";

    document.getElementById("actionsAssistant").innerHTML = `

    <img id="apercuPhotoProfil" style="width:100px;height:100px;border-radius:50%;object-fit:cover;display:none;">
    <input type="file" id="photoProfilInput" accept="image/*">

    <label>
    <input type="checkbox" id="photoProfilConsent">
    Afficher ma photo sur mon CV
    </label>

    <button onclick="enregistrerPhotoProfil()">
    Terminer mon profil ✅
    </button>

    <button onclick="passerPhotoProfil()">
    Passer cette étape ➡️
    </button>

    `;

    document.getElementById("photoProfilInput").addEventListener("change", async function(e){
        let fichier = e.target.files[0];
        if(!fichier) return;

        try {
            let dataUrl = await redimensionnerPhoto(fichier);
            localStorage.setItem("photoTemp", dataUrl);

            let apercu = document.getElementById("apercuPhotoProfil");
            apercu.src = dataUrl;
            apercu.style.display = "block";
        } catch(erreur){
            alert("Impossible de traiter cette image.");
        }
    });

}



function enregistrerPhotoProfil(){

    let consent = document.getElementById("photoProfilConsent").checked;
    localStorage.setItem("photoConsentTemp", consent ? "true" : "false");

    terminerProfilIA();

}



function passerPhotoProfil(){

    localStorage.removeItem("photoTemp");
    localStorage.setItem("photoConsentTemp", "false");

    terminerProfilIA();

}
function enregistrerExperienceIA(){

    let experience =
    document.getElementById("reponseIA").value;


    localStorage.setItem(
        "experienceTemp",
        experience
    );


    demanderLangues();

}
//////////////////////////////////////////////////////
// 📄 GENERATION AUTOMATIQUE DU CV
//////////////////////////////////////////////////////
const LIBELLES_CV = {
    fr: { titre:"CURRICULUM VITAE", profil:"💼 Profil professionnel", competences:"🛠 Compétences", formation:"🎓 Formation", experience:"💻 Expérience", langues:"🌍 Langues", loisirs:"🎯 Loisirs", nonRenseigne:"Non renseigné", outils:"Outils", present:"Présent" },
    en: { titre:"CURRICULUM VITAE", profil:"💼 Professional Profile", competences:"🛠 Skills", formation:"🎓 Education", experience:"💻 Experience", langues:"🌍 Languages", loisirs:"🎯 Interests", nonRenseigne:"Not provided", outils:"Tools", present:"Present" },
    es: { titre:"CURRÍCULUM VITAE", profil:"💼 Perfil profesional", competences:"🛠 Competencias", formation:"🎓 Formación", experience:"💻 Experiencia", langues:"🌍 Idiomas", loisirs:"🎯 Aficiones", nonRenseigne:"No especificado", outils:"Herramientas", present:"Actualidad" },
    zh: { titre:"简历", profil:"💼 职业简介", competences:"🛠 技能", formation:"🎓 教育背景", experience:"💻 工作经验", langues:"🌍 语言", loisirs:"🎯 兴趣爱好", nonRenseigne:"未填写", outils:"工具", present:"至今" }
};

async function genererCVAutomatique(langue, silencieux){

    langue = langue || "fr";

    let profil =
    JSON.parse(
        localStorage.getItem("profil")
    );


    if(!profil){

        alert("Profil introuvable.");
        return;

    }


    let libelles = LIBELLES_CV[langue] || LIBELLES_CV.fr;

    // Textes libres (saisis en français par l'utilisateur) : ce sont eux qu'on envoie
    // à la traduction. Les intitulés de sections utilisent le dictionnaire ci-dessus,
    // plus fiable et instantané. Les noms propres (employeur, école, villes) et les
    // dates ne sont pas traduits.
    let aTraduire = [];

    let ref = (texte) => {
        texte = String(texte || "").trim();
        if(!texte) return -1;
        aTraduire.push(texte);
        return aTraduire.length - 1;
    };

    let exps = (Array.isArray(profil.experiences) && profil.experiences.length) ? profil.experiences : null;
    let forms = (Array.isArray(profil.formations) && profil.formations.length) ? profil.formations : null;
    let langs = (Array.isArray(profil.languesDetail) && profil.languesDetail.length) ? profil.languesDetail : null;

    let r = {
        metier: ref(profil.metier),
        resume: ref(profil.resume),
        competence: ref(profil.competence),
        loisirs: ref(profil.loisirs),
        experience: exps ? -1 : ref(profil.experience),
        formation: forms ? -1 : ref(profil.formation),
        langues: langs ? -1 : ref(profil.langues)
    };

    let rExps = exps ? exps.map(e => ({
        poste: ref(e.poste),
        taches: tachesEnListe(e.taches).map(t => ref(t)),
        outils: ref(e.outils)
    })) : [];

    let rForms = forms ? forms.map(f => ref(f.diplome)) : [];
    let rLangs = langs ? langs.map(l => ref(l.langue + (l.niveau ? " : " + l.niveau : ""))) : [];

    let traduits = aTraduire;

    if(langue !== "fr" && aTraduire.length){

        document.getElementById("contenuDocument").innerHTML =
        `<p>🌐 Traduction du CV en cours...</p>`;

        traduits = await traduireTextes(aTraduire, langue);

    }

    let tr = (i) => (i < 0) ? "" : echapperHTMLTraduction(traduits[i] || "");
    let esc = (t) => echapperHTMLTraduction(t || "");
    let present = libelles.present || "Présent";

    let nomDocument = "CV_" + profil.nom + (langue !== "fr" ? "_" + langue.toUpperCase() : "");

    let photoCv = (profil.photo && profil.photoConsent)
        ? `<img src="${profil.photo}" style="width:100px;height:100px;border-radius:50%;object-fit:cover;display:block;margin:0 auto 10px auto;">`
        : "";

    let localisation = [profil.ville, profil.pays].filter(Boolean).filter((v, i, t) =>
        !(i === 1 && String(t[0]).toLowerCase().includes(String(v).toLowerCase()))
    ).join(", ");

    // Section profil professionnel : métier visé + résumé
    let htmlProfil = (r.metier >= 0 ? `<p><b>${tr(r.metier)}</b></p>` : "") +
                     (r.resume >= 0 ? `<p>${tr(r.resume)}</p>` : "");

    // Section expériences
    let htmlExperience = "";

    if(exps){

        htmlExperience = exps.map((e, i) => {

            let lieu = [e.employeur, e.ville].filter(Boolean).map(esc).join(", ");
            let periode = periodeExperience(e, present);
            let taches = rExps[i].taches.filter(k => k >= 0);

            return `
            <p><b>${tr(rExps[i].poste)}</b>${lieu ? " — " + lieu : ""}${periode ? "<br><i>" + esc(periode) + "</i>" : ""}</p>
            ${taches.length ? "<ul>" + taches.map(k => `<li>${tr(k)}</li>`).join("") + "</ul>" : ""}
            ${rExps[i].outils >= 0 ? `<p>${libelles.outils || "Outils"} : ${tr(rExps[i].outils)}</p>` : ""}
            `;

        }).join("");

    }else if(r.experience >= 0){
        htmlExperience = `<p>${tr(r.experience)}</p>`;
    }

    // Section formations
    let htmlFormation = "";

    if(forms){

        htmlFormation = forms.map((f, i) => {

            let lieu = [f.etablissement, f.ville].filter(Boolean).map(esc).join(", ");

            return `<p><b>${tr(rForms[i])}</b>${lieu ? " — " + lieu : ""}${f.annee ? " (" + esc(f.annee) + ")" : ""}</p>`;

        }).join("");

    }else if(r.formation >= 0){
        htmlFormation = `<p>${tr(r.formation)}</p>`;
    }

    // Section langues
    let htmlLangues = "";

    if(langs){
        htmlLangues = "<ul>" + rLangs.filter(k => k >= 0).map(k => `<li>${tr(k)}</li>`).join("") + "</ul>";
    }else if(r.langues >= 0){
        htmlLangues = `<p>${tr(r.langues)}</p>`;
    }

    let section = (titre, contenu) => contenu ? `<h3>${titre}</h3>${contenu}` : "";

    let cv = `

    <div class="cv">

    ${photoCv}

    <h1>${libelles.titre}</h1>

    <h2>${esc(profil.nom)}</h2>

    ${localisation ? `<p>📍 ${esc(localisation)}</p>` : ""}

    <p>📧 ${esc(profil.email) || libelles.nonRenseigne} &nbsp;|&nbsp; 📞 ${esc(profil.contact) || libelles.nonRenseigne}</p>

    <hr>

    ${section(libelles.profil, htmlProfil)}

    ${section(libelles.experience, htmlExperience)}

    ${section(libelles.formation, htmlFormation)}

    ${section(libelles.competences, r.competence >= 0 ? `<p>${tr(r.competence)}</p>` : "")}

    ${section(libelles.langues, htmlLangues)}

    ${section(libelles.loisirs, r.loisirs >= 0 ? `<p>${tr(r.loisirs)}</p>` : "")}

    </div>

    `;


    document.getElementById("contenuDocument").innerHTML = `

    <div id="zoneDocumentActif" data-nom="${nomDocument}">${cv}</div>

    <div id="boutonsDocumentActif">
    <button onclick="telechargerDocumentHTML('${nomDocument}')">
    ⬇️ Télécharger le CV
    </button>
    <button onclick="modifierDocumentActif()">
    ✏️ Modifier avant envoi
    </button>
    ${genererBoutonsLangue("genererCVAutomatique('LANGUE')", langue)}
    ${offreEnAttenteLettre ? `
    <button onclick="continuerVersLettre()">
    ➡️ Continuer vers la lettre de motivation
    </button>
    ` : ""}
    </div>

    `;



    let documents =
    JSON.parse(
        localStorage.getItem("documents")
    ) || [];

    // On remplace la version existante du CV dans CETTE langue plutôt que
    // d'empiler des doublons à chaque nouvelle génération.
    documents = documents.filter(doc => doc.nom !== nomDocument);

    documents.push({

        nom: nomDocument,

        type:"CV",

        contenu:cv,

        date:new Date().toLocaleString()

    });


    localStorage.setItem(
        "documents",
        JSON.stringify(documents)
    );


    ajouterNotificationUnique(
        "📄 Votre CV a été généré.",
        "documents"
    );

    afficherDocuments();

    // "silencieux" : appelé en plein milieu du flux de candidature (par
    // verifierDocumentsCandidature). On laisse la fonction appelante gérer
    // la navigation, pour ne pas basculer d'onglet et masquer les boutons
    // "Continuer" / "Ajouter ce document" qui doivent rester visibles.
    if(silencieux){
        return;
    }

    // Traduction lancée depuis l'onglet Documents : le résultat s'affiche
    // dans l'onglet Assistant, donc on prévient l'utilisateur avec un bouton OK.
    let sectionDocs = document.getElementById("documents");
    if(sectionDocs && sectionDocs.style.display !== "none"){
        proposerVoirDansAssistant(
            "✅ Votre CV est prêt" + (langue !== "fr" ? " (" + langue.toUpperCase() + ")" : "") + ".<br>Appuyez sur OK pour le voir dans l'onglet Assistant."
        );
        return;
    }

    if(offreEnAttenteLettre){
        signalerSection(
            "assistant",
            "Votre CV a été généré ci-dessus. Vous pouvez le traduire, puis appuyez sur \"Continuer vers la lettre de motivation\"."
        );
    }else{
        signalerSection(
            "documents",
            "Votre CV a été généré. Rendez-vous dans la section 📂 Mes documents pour le télécharger."
        );
    }

}
//////////////////////////////////////////////////////
// 🔔 NOTIFICATIONS
//////////////////////////////////////////////////////

function ajouterNotificationUnique(message, section){

    let notifications =
    JSON.parse(localStorage.getItem("notifications")) || [];

    let existe = notifications.some(
        n => n.message === message
    );

    if(!existe){

        notifications.push({
            message: message,
            date: new Date().toLocaleString(),
            section: section || null
        });

        localStorage.setItem(
            "notifications",
            JSON.stringify(notifications)
        );

        incrementerBadge("notifications");

        if(section && section !== "notifications"){
            incrementerBadge(section);
        }

    }

    afficherNotifications();

}



function afficherNotifications(){

    let zone = document.getElementById("listeNotifications");

    let notifications =
    JSON.parse(localStorage.getItem("notifications")) || [];

    if(notifications.length === 0){
        zone.innerHTML = "Aucune notification.";
        return;
    }

    let html = `
    <button onclick="effacerToutesNotifications()">🧹 Tout effacer</button>
    `;

    notifications.forEach((n, index) => {
        html += `
        <div class="notification">
        ${n.message}<br>
        <small>${n.date}</small>
        ${n.section ? `<br><button onclick="allerA('${n.section}')">📍 Aller à cette section</button>` : ""}
        <button onclick="supprimerNotification(${index})">🗑️ Effacer</button>
        </div>
        `;
    });

    zone.innerHTML = html;

}



function supprimerNotification(index){

    let notifications =
    JSON.parse(localStorage.getItem("notifications")) || [];

    notifications.splice(index, 1);

    localStorage.setItem("notifications", JSON.stringify(notifications));

    afficherNotifications();

}



function effacerToutesNotifications(){

    localStorage.setItem("notifications", JSON.stringify([]));

    afficherNotifications();

}
//////////////////////////////////////////////////////
// 📂 AFFICHER LES DOCUMENTS
//////////////////////////////////////////////////////

function afficherDocuments(){

    let zone = document.getElementById("listeDocuments");

    let documents =
    JSON.parse(localStorage.getItem("documents")) || [];

    if(documents.length === 0){
        zone.innerHTML = "Aucun document.";
        return;
    }

    let html = "";

    documents.forEach((d, index) => {

        let nomJS = String(d.nom).replace(/\\/g,"\\\\").replace(/'/g,"\\'").replace(/"/g,"&quot;");
        let boutonTelecharger;

        if(d.contenu && d.contenu.startsWith("data:")){
            // Document envoyé par l'utilisateur (fichier réel)
            boutonTelecharger = `<button type="button" onclick="telechargerFichierAjoute(${index})">⬇️ Télécharger</button>`;
        }else{
            // Document généré par l'assistant (CV, lettre...)
            boutonTelecharger = `<button onclick="telechargerDocumentHTML('${nomJS}')">⬇️ Télécharger</button>`;
        }

        let boutonsTraduction = "";
        if(d.contenu && d.contenu.startsWith("data:")){
            boutonsTraduction = genererBoutonsTraductionDocument(index);
        }

        let apercu = "";

        if(d.contenu && !d.contenu.startsWith("data:")){
            // Document généré par l'assistant (CV, lettre...) : on peut
            // afficher son contenu directement, sans avoir à télécharger le PDF.
            apercu = `
            <details class="apercu-document">
            <summary>👁️ Voir le contenu</summary>
            <div class="apercu-contenu">${d.contenu}</div>
            </details>
            `;
        }

        // Pour un CV déjà généré (existant depuis une session précédente),
        // on propose aussi les boutons de traduction ici, car le flux
        // automatique ne les affiche que juste après la génération initiale.
        let boutonsLangueCV = "";
        if(d.type === "CV" && d.contenu && !d.contenu.startsWith("data:")){
            boutonsLangueCV = genererBoutonsLangue("genererCVAutomatique('LANGUE')", "fr");
        }

        html += `
        <div class="document">
        📄 ${d.nom} (${d.type})<br>
        <small>${d.date}</small>
        ${boutonTelecharger}
        <button onclick="supprimerDocument('${nomJS}')">🗑️ Supprimer</button>
        ${boutonsLangueCV}
        ${boutonsTraduction}
        ${apercu}
        </div>
        `;
    });

    zone.innerHTML = html;

}



function supprimerDocument(nom){

    let documents =
    JSON.parse(localStorage.getItem("documents")) || [];

    documents = documents.filter(d => d.nom !== nom);

    localStorage.setItem("documents", JSON.stringify(documents));

    afficherDocuments();

}
//////////////////////////////////////////////////////
// ⬇️ TELECHARGEMENT DES DOCUMENTS GENERES (CV, LETTRE)
//////////////////////////////////////////////////////

//////////////////////////////////////////////////////
// 🖼️ ZONE DE CAPTURE POUR html2canvas / html2pdf
//
// IMPORTANT : sur mobile (Android Chrome/WebView), un élément masqué
// via position:fixed + z-index négatif n'est jamais réellement "affiché"
// par le moteur de rendu -> html2canvas capture alors une zone vide,
// ce qui produisait des PDF blancs à chaque téléchargement.
//
// Solution : on garde la zone à capturer bien VISIBLE et dans le flux
// normal du document (ce qu'html2canvas sait toujours capturer
// correctement), mais on la recouvre entièrement avec un écran de
// chargement opaque au premier plan. L'utilisateur ne voit donc jamais
// le contenu brut, juste un message "Génération en cours...".
//////////////////////////////////////////////////////

function creerZoneCapture(contenuHTML){

    let overlay = document.createElement("div");
    overlay.style.position = "fixed";
    overlay.style.top = "0";
    overlay.style.left = "0";
    overlay.style.right = "0";
    overlay.style.bottom = "0";
    overlay.style.background = "white";
    overlay.style.zIndex = "999999";
    overlay.style.display = "flex";
    overlay.style.alignItems = "center";
    overlay.style.justifyContent = "center";
    overlay.style.fontFamily = "Arial, sans-serif";
    overlay.style.fontSize = "16px";
    overlay.style.color = "#1565C0";
    overlay.textContent = "⏳ Génération du document en cours...";

    let zone = document.createElement("div");
    zone.innerHTML = contenuHTML;

    // Position "static" = flux normal, PAS de fixed/absolute avec z-index négatif.
    zone.style.width = "700px";
    zone.style.maxWidth = "700px";
    zone.style.margin = "0 auto";
    zone.style.padding = "25px";
    zone.style.background = "white";
    zone.style.color = "black";

    document.body.appendChild(zone);
    document.body.appendChild(overlay);

    return { overlay: overlay, zone: zone };

}

function nettoyerZoneCapture(overlay, zone){

    if(zone && zone.parentNode) document.body.removeChild(zone);
    if(overlay && overlay.parentNode) document.body.removeChild(overlay);

}



function telechargerDocumentHTML(nom, callback){

    let documents =
    JSON.parse(localStorage.getItem("documents")) || [];

    let doc = documents.find(d => d.nom === nom);

    if(!doc){
        alert("Document introuvable.");
        if(callback) callback();
        return;
    }

    let { overlay, zone } = creerZoneCapture(doc.contenu);

    // Sécurité : si le document contient une image (ex: photo de profil sur
    // le CV), on attend qu'elle soit réellement chargée avant de lancer la
    // capture, sinon html2canvas peut capturer une zone vide à cet endroit.
    let attentesImages = Array.from(zone.querySelectorAll("img")).map(img => {
        if(img.complete) return Promise.resolve();
        return new Promise(resolve => {
            img.onload = resolve;
            img.onerror = resolve;
        });
    });

    Promise.all(attentesImages).then(() => {

    let options = {

        margin: 10,

        filename: nom + ".pdf",

        image: {
            type: "jpeg",
            quality: 0.98
        },

        html2canvas: {
            scale: 2,
            useCORS: true,
            scrollX: 0,
            scrollY: 0
        },

        jsPDF: {
            unit: "mm",
            format: "a4",
            orientation: "portrait"
        }

    };

    html2pdf()
        .set(options)
        .from(zone)
        .save()
        .then(() => {
            nettoyerZoneCapture(overlay, zone);
            if(callback) callback();
        })
        .catch((erreur) => {
            console.error("Erreur lors de la génération du PDF :", erreur);
            alert("Le téléchargement a échoué. Vérifiez la console pour plus de détails.");
            nettoyerZoneCapture(overlay, zone);
            if(callback) callback();
        });

    });

}
//////////////////////////////////////////////////////
// 🔎 RECHERCHE SUR D'AUTRES PLATEFORMES (Facebook, Google, LinkedIn, Indeed)
//
// Facebook et Google n'ont pas d'API publique gratuite permettant de
// récupérer automatiquement leurs offres d'emploi depuis une appli comme
// celle-ci (ça demande un compte développeur validé, souvent payant, et
// c'est contraire à leurs conditions d'utilisation de le faire sans ça).
//
// À la place, on génère des liens de recherche DIRECTS et PRÉ-REMPLIS avec
// le métier et la ville du profil : un clic ouvre directement les
// résultats pertinents sur chaque plateforme, sans que l'utilisateur ait à
// retaper sa recherche.
//////////////////////////////////////////////////////

function afficherRechercheExterne(){

    let zone = document.getElementById("rechercheExterne");

    if(!zone) return;

    let profil = JSON.parse(localStorage.getItem("profil"));

    if(!profil){
        zone.innerHTML = "Créez votre profil pour générer des liens de recherche personnalisés.";
        return;
    }

    let metier = profil.metier || "emploi";
    let ville = profil.ville || "";

    let requete = (metier + " " + ville).trim();
    let requeteEncodee = encodeURIComponent(requete);

    zone.innerHTML = `

    <a class="lien-bouton" target="_blank" rel="noopener" href="https://www.google.com/search?q=${requeteEncodee}&ibp=htl;jobs">🔎 Google Emplois : "${requete}"</a>

    <a class="lien-bouton" target="_blank" rel="noopener" href="https://www.facebook.com/jobs/search/?q=${requeteEncodee}">🔎 Facebook Emplois : "${requete}"</a>

    <a class="lien-bouton" target="_blank" rel="noopener" href="https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(metier)}&location=${encodeURIComponent(ville)}">🔎 LinkedIn : "${requete}"</a>

    <a class="lien-bouton" target="_blank" rel="noopener" href="https://www.indeed.com/jobs?q=${encodeURIComponent(metier)}&l=${encodeURIComponent(ville)}">🔎 Indeed : "${requete}"</a>

    <p><small>💡 Ces boutons ouvrent une recherche déjà pré-remplie sur chaque plateforme. L'appli ne peut pas y récupérer les offres automatiquement (Facebook et Google ne le permettent pas sans accord commercial), mais vous atterrissez directement sur les résultats.</small></p>

    `;

}
//////////////////////////////////////////////////////
// 🔄 INITIALISATION AU CHARGEMENT DE LA PAGE
//////////////////////////////////////////////////////

document.addEventListener("DOMContentLoaded", () => {

    afficherProfilIA();
    afficherCandidatures();
    afficherDocuments();
    afficherNotifications();
    afficherToutesLesOffres();
    afficherRechercheExterne();
    afficherListeOffresManuelles();

});

//////////////////////////////////////////////////////
// 🆕 « NOUVELLES OFFRES » EN HAUT DE L'ONGLET OFFRES
// On remonte le titre + la liste des nouvelles offres au-dessus des offres
// recommandées, pour qu'elles soient la première chose que l'on voit.
//////////////////////////////////////////////////////
function remonterNouvellesOffresEnHaut(){
    try{
        let zoneNouvelles = document.getElementById("offresNouvelles");
        let zoneReco = document.getElementById("offresRecommandees");
        if(!zoneNouvelles || !zoneReco) return;

        // On déplace le bloc COMPLET (details dépliable si déjà créé, sinon
        // titre + zone), jamais la zone seule : sinon il reste un bloc vide
        // qui affiche un nombre mais ne se déplie pas.
        // On s'assure que les deux sections sont bien dépliables AVANT de déplacer.
        garantirEnteteDepliable("offresNouvelles");
        garantirEnteteDepliable("offresRecommandees");
        let blocNouvelles = zoneNouvelles.closest("details.section-offres");
        let blocReco = zoneReco.closest("details.section-offres");
        if(blocNouvelles && blocReco){
            if(blocNouvelles !== blocReco && (blocReco.compareDocumentPosition(blocNouvelles) & Node.DOCUMENT_POSITION_FOLLOWING)){
                blocReco.parentNode.insertBefore(blocNouvelles, blocReco);
            }
            return;
        }

        let estTitre = (el) => el && /^H[1-6]$/.test(el.tagName);
        let titreNouvelles = estTitre(zoneNouvelles.previousElementSibling)
            ? zoneNouvelles.previousElementSibling : null;
        let titreReco = estTitre(zoneReco.previousElementSibling)
            ? zoneReco.previousElementSibling : null;
        let ancre = blocReco || titreReco || zoneReco;
        let parent = ancre.parentNode;
        if(!parent) return;
        if(titreNouvelles) parent.insertBefore(titreNouvelles, ancre);
        parent.insertBefore(zoneNouvelles, ancre);
    }catch(e){
        console.error("Remontée des nouvelles offres :", e);
    }
}

// Appelée aussi après l'affichage des offres (les blocs dépliables sont
// créés à ce moment-là).
if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", remonterNouvellesOffresEnHaut);
}else{
    remonterNouvellesOffresEnHaut();
}

//////////////////////////////////////////////////////
// 🌐 TRADUCTION DES DOCUMENTS AJOUTÉS (onglet Documents)
//
// À coller à la FIN de script.js.
// Formats pris en charge :
//   - PDF avec texte (pdf.js chargé à la demande)
//   - Word .docx (mammoth.js) ; ancien .doc via le Worker (/api/doc-text)
//   - Fichier texte (.txt)
//   - Photo / image (JPG, PNG, WEBP) via OCR Tesseract.js
// + AFFICHAGE du contenu ("Voir le contenu") pour tous ces documents.
// Le texte extrait passe par traduireTextes() -> Worker /api/translate.
//////////////////////////////////////////////////////

const PDFJS_URL = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
const PDFJS_WORKER_URL = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
const MAMMOTH_URL = "https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js";
const TESSERACT_URL = "https://cdnjs.cloudflare.com/ajax/libs/tesseract.js/5.1.1/tesseract.min.js";

// Dernière traduction affichée, par index de document (pour l'enregistrer)
let traductionsDocuments = {};

function echapperHTMLTraduction(texte){
    return String(texte)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

function chargerScriptExterne(url){

    return new Promise((resolve, reject) => {

        let existant = document.querySelector('script[data-src="' + url + '"]');

        if(existant){
            if(existant.dataset.charge === "1"){
                resolve();
            }else{
                existant.addEventListener("load", () => resolve());
                existant.addEventListener("error", () => reject(new Error("Chargement impossible : " + url)));
            }
            return;
        }

        let s = document.createElement("script");
        s.src = url;
        s.dataset.src = url;
        s.onload = () => { s.dataset.charge = "1"; resolve(); };
        s.onerror = () => reject(new Error("Chargement impossible : " + url + " (connexion ?)"));
        document.head.appendChild(s);

    });

}

function dataUrlEnOctets(dataUrl){

    let bin = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
    let octets = new Uint8Array(bin.length);

    for(let i = 0; i < bin.length; i++){
        octets[i] = bin.charCodeAt(i);
    }

    return octets;

}

// Découpe un texte brut en paragraphes (coupe aussi les paragraphes trop longs)
function texteEnParagraphes(texte){

    let paragraphes = [];

    texte.split(/\n\s*\n/).forEach(bloc => {

        let propre = bloc.replace(/\s*\n\s*/g, " ").replace(/\s{2,}/g, " ").trim();

        if(!propre) return;

        if(propre.length <= 900){
            paragraphes.push(propre);
            return;
        }

        // Paragraphe trop long : on coupe aux fins de phrases
        let phrases = propre.match(/[^.!?。]+[.!?。]*\s*/g) || [propre];
        let courant = "";

        phrases.forEach(ph => {
            if((courant + ph).length > 900 && courant){
                paragraphes.push(courant.trim());
                courant = "";
            }
            courant += ph;
        });

        if(courant.trim()) paragraphes.push(courant.trim());

    });

    return paragraphes;

}

async function extrairePDF(dataUrl){

    await chargerScriptExterne(PDFJS_URL);

    pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;

    let pdf = await pdfjsLib.getDocument({ data: dataUrlEnOctets(dataUrl) }).promise;
    let paragraphes = [];

    for(let numero = 1; numero <= pdf.numPages; numero++){

        let page = await pdf.getPage(numero);
        let contenu = await page.getTextContent();

        // 1) regrouper les morceaux de texte en lignes (même hauteur y)
        let lignes = [];
        let ligne = "";
        let yPrec = null;

        contenu.items.forEach(item => {

            let y = item.transform[5];

            if(yPrec !== null && Math.abs(y - yPrec) > 2){
                if(ligne.trim()) lignes.push({ texte: ligne.trim(), y: yPrec });
                ligne = "";
            }

            ligne += item.str + " ";
            yPrec = y;

        });

        if(ligne.trim()) lignes.push({ texte: ligne.trim(), y: yPrec });

        if(lignes.length === 0) continue;

        // 2) regrouper les lignes en paragraphes (grand écart vertical = nouveau paragraphe)
        let ecarts = [];
        for(let i = 1; i < lignes.length; i++){
            ecarts.push(Math.abs(lignes[i - 1].y - lignes[i].y));
        }
        let ecartNormal = ecarts.length ? Math.min(...ecarts.filter(e => e > 0)) : 0;
        if(!isFinite(ecartNormal)) ecartNormal = 0;

        let bloc = lignes[0].texte;

        for(let i = 1; i < lignes.length; i++){

            let ecart = Math.abs(lignes[i - 1].y - lignes[i].y);

            if(ecartNormal && ecart > ecartNormal * 1.6){
                paragraphes.push(bloc);
                bloc = lignes[i].texte;
            }else{
                bloc += " " + lignes[i].texte;
            }

        }

        paragraphes.push(bloc);

    }

    return paragraphes.flatMap(p => texteEnParagraphes(p));

}

async function extraireImageOCR(dataUrl, zone){

    await chargerScriptExterne(TESSERACT_URL);

    if(zone){
        zone.innerHTML = "<p>🔎 Lecture de l'image (OCR)... la première fois, ça télécharge les données de langue, patiente un peu.</p>";
    }

    let resultat = await Tesseract.recognize(dataUrl, "fra+eng");

    return texteEnParagraphes(resultat.data.text || "");

}

// Détection du format par le contenu réel (pas seulement par l'extension)
function detecterFormatDocument(d){

    let virgule = d.contenu.indexOf(",");
    let entete = d.contenu.slice(0, virgule);
    let debut = "";

    try{
        debut = atob(d.contenu.slice(virgule + 1, virgule + 1 + 24));
    }catch(e){}

    let nom = (d.nom || "").toLowerCase();

    if(debut.startsWith("%PDF")) return "pdf";
    if(entete.includes("image/")) return "image";
    if(debut.startsWith("PK")) return /\.docx?$/.test(nom) ? "docx" : "inconnu";
    if(debut.charCodeAt(0) === 0xD0 && debut.charCodeAt(1) === 0xCF) return "doc";
    if(entete.includes("text/") || /\.txt$/.test(nom)) return "txt";

    return "inconnu";

}

const MESSAGE_DOC_ANCIEN = "Ce fichier est au vieux format Word (.doc), que le navigateur ne sait pas lire. Ouvre-le dans Word ou WPS, enregistre-le en .docx ou en PDF, puis ajoute-le à nouveau.";

// Anciens .doc : le texte est extrait par le Worker (route /api/doc-text).
// Le résultat est gardé en mémoire pour ne pas renvoyer le fichier à chaque fois.
let textesDocAncien = {};

async function extraireTexteDocAncien(d){

    if(textesDocAncien[d.nom]) return textesDocAncien[d.nom];

    let reponse;

    try{
        reponse = await fetch(URL_WORKER_API + "/api/doc-text", {
            method: "POST",
            headers: { "Content-Type": "application/octet-stream" },
            body: dataUrlEnOctets(d.contenu)
        });
    }catch(e){
        throw new Error("Connexion impossible : vérifie ta connexion internet puis réessaie.");
    }

    let donnees = {};

    try{ donnees = await reponse.json(); }catch(e){}

    if(!reponse.ok || !donnees.texte){
        throw new Error(MESSAGE_DOC_ANCIEN);
    }

    textesDocAncien[d.nom] = donnees.texte;

    return donnees.texte;

}

// Chaque ligne d'un .doc devient un paragraphe (titres, listes, tableaux)
function paragraphesDocAncien(texte){
    return texteEnParagraphes(texte.replace(/\n/g, "\n\n"));
}

async function extraireTexteDocument(d, zone){

    let format = detecterFormatDocument(d);

    if(format === "pdf"){
        return await extrairePDF(d.contenu);
    }

    if(format === "image"){
        return await extraireImageOCR(d.contenu, zone);
    }

    if(format === "txt"){
        let texte = new TextDecoder("utf-8").decode(dataUrlEnOctets(d.contenu));
        return texteEnParagraphes(texte);
    }

    if(format === "docx"){
        await chargerScriptExterne(MAMMOTH_URL);
        let resultat = await mammoth.extractRawText({ arrayBuffer: dataUrlEnOctets(d.contenu).buffer });
        return texteEnParagraphes(resultat.value || "");
    }

    if(format === "doc"){
        return paragraphesDocAncien(await extraireTexteDocAncien(d));
    }

    throw new Error("Format non pris en charge (PDF, Word .docx, image ou .txt).");

}

// Boutons de langue affichés sous chaque document envoyé par l'utilisateur
function genererBoutonsTraductionDocument(index){

    return `
    <div class="boutons-langue">
    ${LANGUES_DISPONIBLES.filter(l => l.code !== "fr").map(l => `
        <button type="button" onclick="traduireDocumentAjoute(${index}, '${l.code}')">
        🌐 ${l.libelle}
        </button>
    `).join("")}
    </div>
    <div id="traductionDoc-${index}"></div>
    <details class="apercu-document" ontoggle="if(this.open) afficherApercuDocument(${index})">
    <summary>👁️ Voir le contenu</summary>
    <div class="apercu-contenu" id="apercuDoc-${index}"></div>
    </details>
    `;

}

async function traduireDocumentAjoute(index, langue){

    let documents = JSON.parse(localStorage.getItem("documents")) || [];
    let d = documents[index];
    let zone = document.getElementById("traductionDoc-" + index);

    if(!d || !zone) return;

    zone.innerHTML = "<p>📖 Lecture du document...</p>";

    try{

        let paragraphes = await extraireTexteDocument(d, zone);

        if(paragraphes.length === 0){
            zone.innerHTML = "<p>⚠️ Aucun texte détecté. Si c'est un PDF scanné, ajoute-le plutôt en photo (JPG/PNG).</p>";
            return;
        }

        zone.innerHTML = "<p>🌐 Traduction en cours (" + paragraphes.length + " paragraphes)...</p>";

        // Envoi par lots pour ne pas surcharger le Worker
        let traduits = [];
        let lot = [];
        let tailleLot = 0;

        for(let i = 0; i < paragraphes.length; i++){

            lot.push(paragraphes[i]);
            tailleLot += paragraphes[i].length;

            if(lot.length >= 15 || tailleLot > 3000 || i === paragraphes.length - 1){
                let resultat = await traduireTextes(lot, langue, false);
                traduits = traduits.concat(resultat);
                lot = [];
                tailleLot = 0;
            }

        }

        traductionsDocuments[index] = { langue: langue, textes: traduits };

        let html = traduits.map(t => "<p>" + echapperHTMLTraduction(t) + "</p>").join("");

        zone.innerHTML = `
        <details class="apercu-document" open>
        <summary>👁️ Traduction (${langue.toUpperCase()})</summary>
        <div class="apercu-contenu">${html}</div>
        </details>
        <button type="button" onclick="enregistrerTraductionDocument(${index})">💾 Enregistrer dans mes documents</button>
        `;

    }catch(erreur){

        console.error("Erreur traduction document :", erreur);
        zone.innerHTML = "<p>⚠️ " + echapperHTMLTraduction(erreur.message) + "</p>";

    }

}

function enregistrerTraductionDocument(index){

    let t = traductionsDocuments[index];

    if(!t) return;

    let documents = JSON.parse(localStorage.getItem("documents")) || [];
    let source = documents[index];

    if(!source) return;

    let base = source.nom.replace(/\.[^.]+$/, "").replace(/['"<>]/g, "");
    let nom = base + " - " + t.langue.toUpperCase();

    // Évite les doublons de nom (supprimerDocument et telechargerDocumentHTML se basent sur le nom)
    if(documents.some(d => d.nom === nom)){
        nom += " (" + new Date().toLocaleTimeString().replace(/[:\s]/g, "") + ")";
    }

    documents.push({
        nom: nom,
        type: "Traduction",
        contenu: t.textes.map(x => "<p>" + echapperHTMLTraduction(x) + "</p>").join(""),
        date: new Date().toLocaleString()
    });

    localStorage.setItem("documents", JSON.stringify(documents));

    afficherDocuments();

    alert("✅ Traduction enregistrée dans tes documents.");

}

//////////////////////////////////////////////////////
// 👁️ AFFICHAGE DU CONTENU DES DOCUMENTS AJOUTÉS
// Rendu à l'ouverture seulement (pour rester léger).
//////////////////////////////////////////////////////

async function afficherApercuDocument(index){

    let zone = document.getElementById("apercuDoc-" + index);

    if(!zone || zone.dataset.rendu === "1") return;

    let documents = JSON.parse(localStorage.getItem("documents")) || [];
    let d = documents[index];

    if(!d) return;

    zone.dataset.rendu = "1";
    zone.innerHTML = "<p>📖 Chargement du document...</p>";

    try{

        let format = detecterFormatDocument(d);

        if(format === "image"){

            zone.innerHTML = '<img src="' + d.contenu + '" alt="" style="max-width:100%;height:auto;">';

        }else if(format === "txt"){

            let texte = new TextDecoder("utf-8").decode(dataUrlEnOctets(d.contenu));
            zone.innerHTML = '<pre style="white-space:pre-wrap;word-break:break-word;">' + echapperHTMLTraduction(texte) + '</pre>';

        }else if(format === "docx"){

            await chargerScriptExterne(MAMMOTH_URL);
            let resultat = await mammoth.convertToHtml({ arrayBuffer: dataUrlEnOctets(d.contenu).buffer });
            zone.innerHTML = '<div style="word-break:break-word;">' + (resultat.value || "<p>(document vide)</p>") + '</div>';

        }else if(format === "pdf"){

            await chargerScriptExterne(PDFJS_URL);
            pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;

            let pdf = await pdfjsLib.getDocument({ data: dataUrlEnOctets(d.contenu) }).promise;
            let maxPages = Math.min(pdf.numPages, 10);
            let largeur = zone.clientWidth || 320;
            let densite = Math.min(window.devicePixelRatio || 1, 2);

            zone.innerHTML = "";

            for(let n = 1; n <= maxPages; n++){

                let page = await pdf.getPage(n);
                let base = page.getViewport({ scale: 1 });
                let vue = page.getViewport({ scale: (largeur / base.width) * densite });

                let canvas = document.createElement("canvas");
                canvas.width = vue.width;
                canvas.height = vue.height;
                canvas.style.cssText = "width:100%;height:auto;margin-bottom:8px;border:1px solid #ccc;";
                zone.appendChild(canvas);

                await page.render({ canvasContext: canvas.getContext("2d"), viewport: vue }).promise;

            }

            if(pdf.numPages > maxPages){
                zone.insertAdjacentHTML("beforeend", "<p>… " + (pdf.numPages - maxPages) + " page(s) de plus : télécharge le document pour tout voir.</p>");
            }

        }else if(format === "doc"){

            let paragraphes = paragraphesDocAncien(await extraireTexteDocAncien(d));
            zone.innerHTML = paragraphes.map(p => "<p>" + echapperHTMLTraduction(p) + "</p>").join("") || "<p>(document vide)</p>";

        }else{

            zone.innerHTML = "<p>⚠️ Aperçu impossible pour ce format. Utilise « Télécharger ».</p>";

        }

    }catch(erreur){

        console.error("Erreur aperçu document :", erreur);
        zone.dataset.rendu = "0";
        zone.innerHTML = "<p>⚠️ " + echapperHTMLTraduction(erreur.message) + "</p>";

    }

}


//////////////////////////////////////////////////////
// ⬇️ TELECHARGEMENT D'UN FICHIER AJOUTE (via Blob, fiable sur Android)
//////////////////////////////////////////////////////
function telechargerFichierAjoute(index){
    let d = (JSON.parse(localStorage.getItem("documents")) || [])[index];
    if(!d || !d.contenu) return;
    fetch(d.contenu).then(r => r.blob()).then(b => {
        let u = URL.createObjectURL(b);
        let a = document.createElement("a");
        a.href = u; a.download = d.nom;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(u), 10000);
    }).catch(() => alert("Téléchargement impossible."));
}


//////////////////////////////////////////////////////
// 👤 PROFIL UNIFIÉ (création + mise à jour) AVEC LISTES
//
// Un seul formulaire pour créer ou modifier le profil :
//   1. Identité (photo, nom, e-mail, téléphone, ville, pays)
//   2. Résumé professionnel (métier visé + résumé)
//   3. Expériences (liste)
//   4. Formations (liste) + niveau d'études
//   5. Compétences, langues avec niveau (liste), loisirs
// Les anciens champs (experience, formation, langues) sont recalculés
// automatiquement à partir des listes : le filtre d'offres, le score et
// les lettres de motivation continuent donc de fonctionner.
//////////////////////////////////////////////////////

const NIVEAUX_LANGUE = ["Langue maternelle", "Courant", "Intermédiaire", "Notions"];

function echapperAttr(texte){
    return String(texte === null || texte === undefined ? "" : texte)
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

function tachesEnListe(valeur){
    if(Array.isArray(valeur)) return valeur.map(t => String(t).trim()).filter(Boolean);
    return String(valeur || "").split(/\n+/).map(t => t.trim()).filter(Boolean);
}

// ---------- Blocs du formulaire ----------

function blocExperienceHTML(e){

    e = e || {};

    return `
    <div class="bloc-profil" style="border:1px solid #ccc;border-radius:8px;padding:8px;margin:8px 0;">
        <label>Poste</label>
        <input class="exp-poste" value="${echapperAttr(e.poste)}" placeholder="Ex : Agent back office">
        <label>Employeur</label>
        <input class="exp-employeur" value="${echapperAttr(e.employeur)}" placeholder="Ex : MTN Guinée">
        <label>Ville / pays</label>
        <input class="exp-ville" value="${echapperAttr(e.ville)}" placeholder="Ex : Conakry">
        <label>Début (année)</label>
        <input class="exp-debut" value="${echapperAttr(e.debut)}" placeholder="2019" inputmode="numeric">
        <label>Fin (année, ou Présent)</label>
        <input class="exp-fin" value="${echapperAttr(e.fin)}" placeholder="2021 ou Présent">
        <label>Tâches principales (une par ligne)</label>
        <textarea class="exp-taches" rows="3" placeholder="Une tâche par ligne">${echapperHTMLTraduction(tachesEnListe(e.taches).join("\n"))}</textarea>
        <label>Outils utilisés (facultatif)</label>
        <input class="exp-outils" value="${echapperAttr(e.outils)}" placeholder="Ex : Excel, logiciel de caisse">
        <button type="button" onclick="this.closest('.bloc-profil').remove()">🗑️ Supprimer cette expérience</button>
    </div>
    `;

}

function blocFormationHTML(f){

    f = f || {};

    return `
    <div class="bloc-profil" style="border:1px solid #ccc;border-radius:8px;padding:8px;margin:8px 0;">
        <label>Diplôme</label>
        <input class="form-diplome" value="${echapperAttr(f.diplome)}" placeholder="Ex : Technicien spécialisé en développement informatique">
        <label>Établissement</label>
        <input class="form-etablissement" value="${echapperAttr(f.etablissement)}" placeholder="Ex : École polytechnique de Safi">
        <label>Ville / pays</label>
        <input class="form-ville" value="${echapperAttr(f.ville)}" placeholder="Ex : Safi, Maroc">
        <label>Année</label>
        <input class="form-annee" value="${echapperAttr(f.annee)}" placeholder="2012" inputmode="numeric">
        <button type="button" onclick="this.closest('.bloc-profil').remove()">🗑️ Supprimer cette formation</button>
    </div>
    `;

}

function blocLangueHTML(l){

    l = l || {};

    let niveaux = NIVEAUX_LANGUE.slice();
    if(l.niveau && !niveaux.includes(l.niveau)) niveaux.push(l.niveau);

    return `
    <div class="bloc-profil" style="border:1px solid #ccc;border-radius:8px;padding:8px;margin:8px 0;">
        <label>Langue</label>
        <input class="lang-nom" value="${echapperAttr(l.langue)}" placeholder="Ex : Français">
        <label>Niveau</label>
        <select class="lang-niveau">
            <option value="">— Niveau —</option>
            ${niveaux.map(n => `<option value="${echapperAttr(n)}" ${n === l.niveau ? "selected" : ""}>${echapperHTMLTraduction(n)}</option>`).join("")}
        </select>
        <button type="button" onclick="this.closest('.bloc-profil').remove()">🗑️ Supprimer cette langue</button>
    </div>
    `;

}

function ajouterBlocExperience(e){
    document.getElementById("listeExperiences").insertAdjacentHTML("beforeend", blocExperienceHTML(e));
}

function ajouterBlocFormation(f){
    document.getElementById("listeFormations").insertAdjacentHTML("beforeend", blocFormationHTML(f));
}

function ajouterBlocLangue(l){
    document.getElementById("listeLangues").insertAdjacentHTML("beforeend", blocLangueHTML(l));
}

// Lit tous les blocs d'une liste ; les blocs entièrement vides sont ignorés.
function lireBlocsProfil(idConteneur, champs){

    let resultat = [];

    document.querySelectorAll("#" + idConteneur + " .bloc-profil").forEach(bloc => {

        let objet = {};
        let vide = true;

        Object.keys(champs).forEach(cle => {
            let el = bloc.querySelector(champs[cle]);
            let valeur = el ? el.value.trim() : "";
            objet[cle] = valeur;
            if(valeur) vide = false;
        });

        if(!vide) resultat.push(objet);

    });

    return resultat;

}

function blocEstVide(bloc){

    let vide = true;

    bloc.querySelectorAll("input, textarea, select").forEach(el => {
        if(el.value.trim()) vide = false;
    });

    return vide;

}

function listeContientDonnees(idConteneur){

    let contient = false;

    document.querySelectorAll("#" + idConteneur + " .bloc-profil").forEach(bloc => {
        if(!blocEstVide(bloc)) contient = true;
    });

    return contient;

}

// ---------- Données de départ du formulaire (avec reprise de l'ancien format) ----------

function listesPourFormulaire(profil){

    let experiences = [];
    let formations = [];
    let langues = [];

    if(Array.isArray(profil.experiences)){
        experiences = profil.experiences;
    }else if(profil.experience && !/^aucune/i.test(profil.experience)){
        // Ancien profil : tout le texte est repris dans une première expérience
        experiences = [{ poste: profil.experience }];
    }

    if(Array.isArray(profil.formations)){
        formations = profil.formations;
    }else if(profil.formation){
        formations = [{ diplome: profil.formation }];
    }

    if(Array.isArray(profil.languesDetail)){
        langues = profil.languesDetail;
    }else if(profil.langues){
        String(profil.langues).split(/[,;]\s*/).forEach(morceau => {
            morceau = morceau.trim();
            if(!morceau) return;
            let m = morceau.match(/^(.*?)\s*\((.*)\)$/);
            langues.push(m ? { langue: m[1].trim(), niveau: m[2].trim() } : { langue: morceau, niveau: "" });
        });
    }

    return { experiences: experiences, formations: formations, langues: langues };

}

// ---------- Recalcul des anciens champs à partir des listes ----------

function anneeDansTexte(texte){
    let m = String(texte || "").match(/(?:19|20)\d{2}/);
    return m ? Number(m[0]) : 0;
}

function periodeExperience(e, present){

    let debut = String(e.debut || "").trim();
    let fin = String(e.fin || "").trim();

    if(/^(pr[ée]sent|actuel|en cours|aujourd)/i.test(fin)) fin = present || "Présent";

    if(debut && fin) return debut + " – " + fin;
    if(debut) return debut + " – " + (present || "Présent");

    return fin;

}

// Total d'années d'expérience (les périodes qui se chevauchent ne sont comptées qu'une fois)
function totalAnneesExperience(experiences){

    let anneeCourante = new Date().getFullYear();
    let intervalles = [];

    experiences.forEach(e => {

        let debut = anneeDansTexte(e.debut);
        if(!debut) return;

        let fin = anneeDansTexte(e.fin) || anneeCourante;
        if(fin < debut) return;

        intervalles.push([debut, fin]);

    });

    intervalles.sort((a, b) => a[0] - b[0]);

    let total = 0;
    let courant = null;

    intervalles.forEach(iv => {
        if(!courant){
            courant = [iv[0], iv[1]];
        }else if(iv[0] <= courant[1]){
            courant[1] = Math.max(courant[1], iv[1]);
        }else{
            total += courant[1] - courant[0];
            courant = [iv[0], iv[1]];
        }
    });

    if(courant) total += courant[1] - courant[0];

    return total;

}

function recalculerChampsProfil(profil){

    let exps = profil.experiences || [];
    let forms = profil.formations || [];
    let langs = profil.languesDetail || [];

    if(exps.length){

        let texte = exps.map(e => {
            let ligne = e.poste || "";
            if(e.employeur) ligne += (ligne ? " chez " : "") + e.employeur;
            let periode = periodeExperience(e);
            if(periode) ligne += " (" + periode + ")";
            return ligne;
        }).filter(Boolean).join(" ; ");

        let total = totalAnneesExperience(exps);
        if(total > 0) texte += " — " + total + (total > 1 ? " ans" : " an") + " d'expérience au total";

        profil.experience = texte || "Aucune expérience";

    }else{
        profil.experience = "Aucune expérience";
    }

    profil.formation = forms.map(f => f.diplome).filter(Boolean).join(" ; ");

    profil.langues = langs.map(l => l.langue + (l.niveau ? " (" + l.niveau + ")" : "")).join(", ");

}

// ---------- Formulaire unifié ----------

function afficherFormulaireProfil(profil, creation){

    let listes = listesPourFormulaire(profil);

    document.getElementById("messageAssistant").innerHTML = creation
        ? "👋 Bienvenue ! Créons votre profil professionnel. Vous pouvez remplir le formulaire à la main, ou ajouter votre CV dans l'onglet Documents puis appuyer sur « Remplir depuis mon CV ». Le <b>métier recherché</b> est le champ le plus important."
        : "✏️ Modifiez les informations ci-dessous, puis validez. Le <b>métier recherché</b> est le champ le plus important : c'est lui qui détermine les offres qui vous seront proposées.";

    document.getElementById("actionsAssistant").innerHTML = `

    <button type="button" onclick="remplirProfilDepuisCV()">📄 Remplir depuis mon CV</button>
    <div id="messageRemplissageCV"></div>

    <h4>👤 1. Identité</h4>

    <label>Photo de profil (optionnelle)</label>
    ${profil.photo ? `<img id="apercuPhotoProfil" src="${profil.photo}" style="width:100px;height:100px;border-radius:50%;object-fit:cover;display:block;">` : `<img id="apercuPhotoProfil" style="width:100px;height:100px;border-radius:50%;object-fit:cover;display:none;">`}
    <input type="file" id="modifPhoto" accept="image/*">
    <small>Conseil : photo nette, fond clair et uni, cadrage classique.</small>

    <label>
    <input type="checkbox" id="modifPhotoConsent" ${profil.photoConsent ? "checked" : ""}>
    Afficher ma photo sur mon CV
    </label>

    <label>Nom</label>
    <input id="modifNom" value="${echapperAttr(profil.nom)}">

    <label>Email</label>
    <input id="modifEmail" type="email" value="${echapperAttr(profil.email)}">

    <label>Contact (téléphone)</label>
    <input id="modifContact" value="${echapperAttr(profil.contact)}">

    <label>Ville</label>
    <input id="modifVille" value="${echapperAttr(profil.ville)}">

    <label>Pays de résidence</label>
    <input id="modifPays" value="${echapperAttr(profil.pays || 'Guinée')}">

    <h4>💼 2. Résumé professionnel</h4>

    <label>Métier recherché</label>
    <input id="modifMetier" value="${echapperAttr(profil.metier)}" placeholder="Ex : Comptable, Électricien, Enseignant...">

    <label>Résumé (2 à 3 lignes : métier, années d'expérience, points forts, outils)</label>
    <textarea id="modifResume" rows="4" placeholder="Ex : Comptable avec 5 ans d'expérience en PME. Rigoureux, à l'aise avec Excel et les logiciels de gestion.">${echapperHTMLTraduction(profil.resume || "")}</textarea>

    <h4>🧰 3. Expériences</h4>

    <div id="listeExperiences"></div>
    <button type="button" onclick="ajouterBlocExperience()">➕ Ajouter une expérience</button>

    <label>Niveau d'expérience (sert à masquer les offres trop avancées)</label>
    <select id="modifNiveauExp">
        <option value="0" ${!profil.niveauExp ? "selected" : ""}>Automatique (d'après mes expériences)</option>
        <option value="1" ${profil.niveauExp === 1 ? "selected" : ""}>${NIVEAUX_EXPERIENCE[1]}</option>
        <option value="2" ${profil.niveauExp === 2 ? "selected" : ""}>${NIVEAUX_EXPERIENCE[2]}</option>
        <option value="3" ${profil.niveauExp === 3 ? "selected" : ""}>${NIVEAUX_EXPERIENCE[3]}</option>
        <option value="4" ${profil.niveauExp === 4 ? "selected" : ""}>${NIVEAUX_EXPERIENCE[4]}</option>
    </select>

    <h4>🎓 4. Formations</h4>

    <div id="listeFormations"></div>
    <button type="button" onclick="ajouterBlocFormation()">➕ Ajouter une formation</button>

    <label>Niveau d'études</label>
    <select id="modifNiveau">
        <option value="0" ${!niveauChoisiProfil(profil) ? "selected" : ""}>Automatique (d'après mes formations)</option>
        ${[1,2,3,4,5,6,7,8].map(n => `<option value="${n}" ${niveauChoisiProfil(profil) === n ? "selected" : ""}>${NIVEAUX_ETUDES[n]}</option>`).join("")}
    </select>

    <h4>🛠 5. Compétences et langues</h4>

    <label>Compétences (séparées par des virgules : outils, logiciels, savoir-faire)</label>
    <input id="modifCompetence" value="${echapperAttr(profil.competence)}" placeholder="Ex : Excel, saisie de données, gestion de stock">

    <label>Langues</label>
    <div id="listeLangues"></div>
    <button type="button" onclick="ajouterBlocLangue()">➕ Ajouter une langue</button>

    <label>Loisirs</label>
    <input id="modifLoisirs" value="${echapperAttr(profil.loisirs)}">

    <h4>⚙️ Recherche d'emploi</h4>

    <label>Mode de travail préféré</label>
    <select id="modifPreference">
        <option value="" ${!profil.preference ? "selected" : ""}>Peu importe</option>
        <option value="presentiel" ${profil.preference === "presentiel" ? "selected" : ""}>Présentiel</option>
        <option value="distance" ${profil.preference === "distance" ? "selected" : ""}>À distance</option>
        <option value="hybride" ${profil.preference === "hybride" ? "selected" : ""}>Hybride</option>
    </select>

    <button onclick="enregistrerModificationsProfil()">${creation ? "✅ Créer mon profil" : "💾 Enregistrer les modifications"}</button>
    ${creation ? "" : `<button onclick="afficherProfilIA()">Annuler</button>`}

    `;

    // Listes : au moins un bloc vide pour guider la saisie
    (listes.experiences.length ? listes.experiences : [{}]).forEach(e => ajouterBlocExperience(e));
    (listes.formations.length ? listes.formations : [{}]).forEach(f => ajouterBlocFormation(f));
    (listes.langues.length ? listes.langues : [{}]).forEach(l => ajouterBlocLangue(l));

    // Prévisualisation immédiate dès qu'un fichier est choisi
    document.getElementById("modifPhoto").addEventListener("change", async function(e){
        let fichier = e.target.files[0];
        if(!fichier) return;

        try {
            let dataUrl = await redimensionnerPhoto(fichier);
            let apercu = document.getElementById("apercuPhotoProfil");
            apercu.src = dataUrl;
            apercu.style.display = "block";
        } catch(erreur){
            alert("Impossible de traiter cette image.");
        }
    });

}

function modifierProfilFormulaire(){

    let profil = JSON.parse(localStorage.getItem("profil"));

    if(!profil){
        demarrerCreationProfil();
        return;
    }

    afficherFormulaireProfil(profil, false);

}

// Création du profil : même formulaire que la modification (remplace l'ancien
// assistant question par question, qui reste dans le fichier sans être utilisé).
function demarrerCreationProfil(){
    afficherFormulaireProfil({}, true);
}

function finaliserCreationProfil(){

    document.getElementById("messageAssistant").innerHTML =
    "🎉 Votre profil professionnel est terminé.<br><br>🤖 Je vais maintenant analyser les opportunités adaptées à votre profil.";

    document.getElementById("actionsAssistant").innerHTML =
    "🤖 Recherche des opportunités adaptées...";

    setTimeout(() => {
        rechercherOffresAPI();
    }, 1500);

    afficherProfilIA();

    afficherRechercheExterne();

    ajouterNotificationUnique(
        "✅ Votre profil professionnel a été créé.",
        "profilSection"
    );

    signalerSection(
        "profilSection",
        "Votre profil est prêt, rendez-vous dans la section 👤 Mon profil pour le consulter."
    );

}

async function enregistrerModificationsProfil(){

    let existant = JSON.parse(localStorage.getItem("profil"));
    let creation = !existant;
    let profil = existant || {};

    let champ = (id) => {
        let el = document.getElementById(id);
        return el ? el.value.trim() : "";
    };

    profil.nom = champ("modifNom");
    profil.email = champ("modifEmail");
    profil.contact = champ("modifContact");
    profil.ville = champ("modifVille");
    profil.pays = champ("modifPays") || "Guinée";
    profil.metier = champ("modifMetier");
    profil.resume = champ("modifResume");
    profil.competence = champ("modifCompetence");
    profil.loisirs = champ("modifLoisirs");
    profil.niveau = Number(document.getElementById("modifNiveau").value) || null;
    profil.niveauV = 3;
    profil.niveauExp = Number(document.getElementById("modifNiveauExp").value) || 0;
    profil.preference = document.getElementById("modifPreference").value;
    localStorage.removeItem("elargirRecherche");

    profil.experiences = lireBlocsProfil("listeExperiences", {
        poste: ".exp-poste", employeur: ".exp-employeur", ville: ".exp-ville",
        debut: ".exp-debut", fin: ".exp-fin", taches: ".exp-taches", outils: ".exp-outils"
    }).map(e => { e.taches = tachesEnListe(e.taches); return e; });

    profil.formations = lireBlocsProfil("listeFormations", {
        diplome: ".form-diplome", etablissement: ".form-etablissement",
        ville: ".form-ville", annee: ".form-annee"
    });

    profil.languesDetail = lireBlocsProfil("listeLangues", {
        langue: ".lang-nom", niveau: ".lang-niveau"
    }).filter(l => l.langue);

    if(!profil.nom || !profil.metier){
        alert("Le nom et le métier recherché sont obligatoires.");
        return;
    }

    // Anciens champs (experience, formation, langues) recalculés depuis les listes
    recalculerChampsProfil(profil);

    // Photo : si un nouveau fichier a été choisi, on le traite ;
    // sinon on garde la photo déjà enregistrée (le cas échéant).
    let fichierPhoto = document.getElementById("modifPhoto").files[0];
    if(fichierPhoto){
        try {
            profil.photo = await redimensionnerPhoto(fichierPhoto);
        } catch(erreur){
            alert("Impossible de traiter la photo, elle n'a pas été enregistrée.");
        }
    }

    profil.photoConsent = document.getElementById("modifPhotoConsent").checked;

    localStorage.setItem("profil", JSON.stringify(profil));

    if(creation){
        finaliserCreationProfil();
        return;
    }

    afficherProfilIA();

    document.getElementById("messageAssistant").innerHTML =
    "✅ Profil mis à jour. Relancez une recherche pour actualiser vos offres recommandées selon vos nouvelles informations.";

    document.getElementById("actionsAssistant").innerHTML = `
    <button onclick="assistantIA()">🔄 Relancer la recherche avec mon profil à jour</button>
    `;

}

// ---------- Affichage du profil (section « Mon profil ») ----------

function htmlExperiencesProfil(profil){

    if(Array.isArray(profil.experiences) && profil.experiences.length){

        return "<p>💻 <b>Expériences</b></p>" + profil.experiences.map(e => {
            let periode = periodeExperience(e);
            return "<p>• <b>" + echapperHTMLTraduction(e.poste || "") + "</b>" +
                (e.employeur ? " — " + echapperHTMLTraduction(e.employeur) : "") +
                (periode ? " (" + echapperHTMLTraduction(periode) + ")" : "") + "</p>";
        }).join("");

    }

    return "<p>💻 " + echapperHTMLTraduction(profil.experience || "") + "</p>";

}

function htmlFormationsProfil(profil){

    if(Array.isArray(profil.formations) && profil.formations.length){

        return "<p>🎓 <b>Formations</b></p>" + profil.formations.map(f => {
            let lieu = [f.etablissement, f.ville].filter(Boolean).join(", ");
            return "<p>• <b>" + echapperHTMLTraduction(f.diplome || "") + "</b>" +
                (lieu ? " — " + echapperHTMLTraduction(lieu) : "") +
                (f.annee ? " (" + echapperHTMLTraduction(f.annee) + ")" : "") + "</p>";
        }).join("");

    }

    return "<p>🎓 " + echapperHTMLTraduction(profil.formation || "") + "</p>";

}


//////////////////////////////////////////////////////
// 📄 REMPLIR LE FORMULAIRE DE PROFIL DEPUIS UN CV (onglet Documents)
//
// À coller à la FIN de script.js (après le bloc « PROFIL UNIFIÉ »).
// Utilise le CV le plus récent de type « CV » ; sinon propose de choisir parmi
// les fichiers ajoutés. Réutilise extraireTexteDocument() (PDF, Word, .doc,
// image/OCR, .txt), puis envoie le texte au Worker (/api/extract-profil).
// Remplit aussi les listes d'expériences, de formations et de langues.
// Rien n'est enregistré tant que l'utilisateur ne clique pas sur « Enregistrer ».
//////////////////////////////////////////////////////

// Champs simples du formulaire
const CHAMPS_PROFIL_CV = [
    { cle: "nom",        id: "modifNom",        libelle: "Nom" },
    { cle: "email",      id: "modifEmail",      libelle: "Email" },
    { cle: "contact",    id: "modifContact",    libelle: "Téléphone" },
    { cle: "ville",      id: "modifVille",      libelle: "Ville" },
    { cle: "pays",       id: "modifPays",       libelle: "Pays" },
    { cle: "metier",     id: "modifMetier",     libelle: "Métier recherché" },
    { cle: "resume",     id: "modifResume",     libelle: "Résumé" },
    { cle: "competence", id: "modifCompetence", libelle: "Compétences" },
    { cle: "loisirs",    id: "modifLoisirs",    libelle: "Loisirs" }
];

// Listes du formulaire
const LISTES_PROFIL_CV = [
    { cle: "experiences", conteneur: "listeExperiences", libelle: "Expériences", ajouter: (x) => ajouterBlocExperience(x) },
    { cle: "formations",  conteneur: "listeFormations",  libelle: "Formations",  ajouter: (x) => ajouterBlocFormation(x) },
    { cle: "langues",     conteneur: "listeLangues",     libelle: "Langues",     ajouter: (x) => ajouterBlocLangue(x) }
];

// Fichiers réellement envoyés par l'utilisateur (pas les CV générés par l'appli)
function fichiersAjoutes(){

    let documents = JSON.parse(localStorage.getItem("documents")) || [];
    let liste = [];

    documents.forEach((d, index) => {
        if(d.contenu && d.contenu.startsWith("data:")){
            liste.push({ doc: d, index: index });
        }
    });

    return liste;

}

function marquerChampRempli(el){

    el.style.backgroundColor = "#fff8d6";

    el.addEventListener("input", function retirer(){
        el.style.backgroundColor = "";
        el.removeEventListener("input", retirer);
    });

}

async function remplirProfilDepuisCV(indexChoisi){

    let zone = document.getElementById("messageRemplissageCV");
    if(!zone) return;

    let fichiers = fichiersAjoutes();
    let choisi = null;

    if(indexChoisi !== undefined){
        choisi = fichiers.find(f => f.index === indexChoisi) || null;
    }

    // 1) un document de type CV (le plus récent)
    if(!choisi){
        let cvs = fichiers.filter(f => /cv|curriculum/i.test(f.doc.type || ""));
        if(cvs.length) choisi = cvs[cvs.length - 1];
    }

    // 2) sinon : on propose les fichiers ajoutés (hors photos d'identité)
    if(!choisi){

        let candidats = fichiers.filter(f => !/photo/i.test(f.doc.type || ""));

        if(candidats.length === 0){
            zone.innerHTML = "⚠️ Aucun fichier trouvé. Va dans l'onglet Documents, ajoute ton CV (PDF, Word ou photo), puis reviens ici.";
            return;
        }

        if(candidats.length === 1){
            choisi = candidats[0];
        }else{
            zone.innerHTML = "Quel fichier est ton CV ?" + candidats.map(f =>
                `<button type="button" onclick="remplirProfilDepuisCV(${f.index})">📄 ${echapperHTMLTraduction(f.doc.nom)} (${echapperHTMLTraduction(f.doc.type || "")})</button>`
            ).join("");
            return;
        }

    }

    let cv = choisi.doc;

    zone.innerHTML = "⏳ Lecture du CV « " + echapperHTMLTraduction(cv.nom) + " »...";

    try{

        let paragraphes = await extraireTexteDocument(cv, zone);
        let texte = paragraphes.join("\n");

        if(texte.trim().length < 40){
            throw new Error("Aucun texte lisible dans ce CV (PDF scanné ?). Ajoute-le en .docx, en PDF avec texte, ou en photo.");
        }

        zone.innerHTML = "🤖 Analyse du CV en cours (cela peut prendre une dizaine de secondes)...";

        let reponse;

        try{
            reponse = await fetch(URL_WORKER_API + "/api/extract-profil", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ texte: texte })
            });
        }catch(e){
            throw new Error("Connexion impossible : vérifie ta connexion internet puis réessaie.");
        }

        let donnees = {};
        try{ donnees = await reponse.json(); }catch(e){}

        if(!reponse.ok || !donnees.profil){
            throw new Error(donnees.erreur || "L'analyse du CV a échoué. Réessaie dans un moment.");
        }

        appliquerProfilExtraitDuCV(donnees.profil, zone);

    }catch(erreur){
        zone.innerHTML = "⚠️ " + echapperHTMLTraduction(erreur.message || "Erreur inconnue.");
    }

}

function appliquerProfilExtraitDuCV(p, zone){

    // 1) Champs qui contiennent déjà autre chose que ce que dit le CV
    let conflits = [];

    CHAMPS_PROFIL_CV.forEach(c => {

        let el = document.getElementById(c.id);
        if(!el || !p[c.cle]) return;

        let actuel = el.value.trim().toLowerCase();
        if(actuel && actuel !== String(p[c.cle]).trim().toLowerCase()){
            conflits.push(c.libelle);
        }

    });

    LISTES_PROFIL_CV.forEach(l => {
        if(Array.isArray(p[l.cle]) && p[l.cle].length && listeContientDonnees(l.conteneur)){
            conflits.push(l.libelle);
        }
    });

    let selectNiveau = document.getElementById("modifNiveau");
    let niveauCV = Number(p.niveau) || 0;
    let niveauActuel = selectNiveau ? Number(selectNiveau.value) || 0 : 0;

    if(niveauCV && niveauActuel && niveauCV !== niveauActuel){
        conflits.push("Niveau d'études");
    }

    let remplacer = true;

    if(conflits.length){
        remplacer = confirm(
            "Certaines infos du CV sont différentes de celles déjà saisies (" + conflits.join(", ") + ").\n\n" +
            "OK = remplacer par celles du CV\n" +
            "Annuler = ne remplir que ce qui est vide"
        );
    }

    let remplis = [];

    // 2) Champs simples
    CHAMPS_PROFIL_CV.forEach(c => {

        let el = document.getElementById(c.id);
        if(!el || !p[c.cle]) return;

        if(el.value.trim() && !remplacer) return;
        if(el.value.trim() === String(p[c.cle]).trim()) return;

        el.value = p[c.cle];
        marquerChampRempli(el);
        remplis.push(c.libelle);

    });

    // 3) Niveau d'études
    if(selectNiveau && niveauCV && selectNiveau.querySelector('option[value="' + niveauCV + '"]')){

        if((!niveauActuel || remplacer) && niveauActuel !== niveauCV){
            selectNiveau.value = String(niveauCV);
            marquerChampRempli(selectNiveau);
            remplis.push("Niveau d'études");
        }

    }

    // 4) Listes : remplacées si on a dit OK, ou remplies seulement si elles sont vides
    LISTES_PROFIL_CV.forEach(l => {

        let elements = p[l.cle];
        if(!Array.isArray(elements) || elements.length === 0) return;

        let conteneur = document.getElementById(l.conteneur);
        if(!conteneur) return;

        if(listeContientDonnees(l.conteneur) && !remplacer) return;

        conteneur.innerHTML = "";
        elements.forEach(x => l.ajouter(x));
        conteneur.querySelectorAll(".bloc-profil").forEach(b => { b.style.backgroundColor = "#fff8d6"; });
        remplis.push(l.libelle);

    });

    if(remplis.length === 0){
        zone.innerHTML = "ℹ️ Rien de nouveau à remplir : le formulaire contient déjà les infos de ton CV (ou le CV ne contient pas ces infos).";
        return;
    }

    zone.innerHTML =
    "✅ Rempli depuis le CV : <b>" + remplis.join(", ") + "</b> (surligné en jaune).<br>" +
    "L'analyse peut se tromper : vérifie surtout le <b>métier recherché</b>, les dates et les tâches de chaque expérience, " +
    "puis clique sur le bouton d'enregistrement en bas. Rien n'est enregistré avant.";

}


//////////////////////////////////////////////////////
// 🔎 RECHERCHE INDÉPENDANTE (résultats gardés 24 h)
//////////////////////////////////////////////////////
// Bloc ajouté en haut de l'onglet Offres. Il ne dépend NI du profil NI des
// offres déjà trouvées : on tape un métier (et si on veut un lieu, un niveau
// d'études maximum, télétravail seulement), le Worker cherche, et les
// résultats sont gardés à part (localStorage « rechercheIndependante »).
// Ils disparaissent automatiquement 24 h après la recherche.
const RI_CLE = "rechercheIndependante";
const RI_DUREE_MS = 24 * 60 * 60 * 1000;
const RI_LIEUX = {
    "guinee": ["guinee","guinea","conakry","coyah","kindia","kankan","labe","nzerekore","boke","mamou","siguiri","dubreka","fria"],
    "guinea": ["guinee","guinea","conakry","coyah","kindia","kankan","labe","nzerekore","boke","mamou","siguiri","dubreka","fria"],
    "conakry": ["conakry"],
    "afrique": ["afrique","africa","guinee","guinea","senegal","mali","cote d ivoire","ivory coast","burkina","benin","togo","niger","cameroun","cameroon","nigeria","ghana","maroc","morocco","tunisie","algerie"]
};
let riEnCours = false;
let riToutes = false;

function riLireStockage(){
    try{
        let d = JSON.parse(localStorage.getItem(RI_CLE));
        if(d && d.le && Array.isArray(d.jobs) && (Date.now() - d.le) < RI_DUREE_MS){
            return d;
        }
    }catch(e){}
    try{ localStorage.removeItem(RI_CLE); }catch(e){}
    return null;
}

function riCorrespondLieu(o, lieu){
    let n = normaliserTexte(lieu);
    if(!n) return true;
    let t = normaliserTexte([o.lieu, o.pays, o.source].filter(Boolean).join(" "));
    if(RI_LIEUX[n]) return RI_LIEUX[n].some(m => t.includes(m));
    return n.split(" ").every(m => t.includes(m));
}

// Garde l'offre mais raccourcit les textes très longs (le stockage du téléphone est limité)
function riAlleger(o){
    let c = {};
    Object.keys(o).forEach(k => {
        let v = o[k];
        c[k] = (typeof v === "string" && v.length > 600) ? v.slice(0, 600) : v;
    });
    delete c.id;
    return c;
}

function riNiveauOk(o, niveauMax){
    let n = 0;
    try{ n = niveauRequisOffre(o) || 0; }catch(e){}
    return n === 0 || n <= niveauMax;
}

// Recherche approfondie IA (Worker /api/deep-search) pour le métier tapé, sans le profil.
// Lieu Guinée -> zone « guinee » ; pas de lieu -> « tous » ; autre lieu -> « monde » avec ce pays.
async function riRechercheIA(metier, lieu){
    let n = normaliserTexte(lieu);
    let zone = !n ? "tous" : (RI_LIEUX[n] && RI_LIEUX[n].includes("conakry") ? "guinee" : "monde");
    let reponse = await fetch(URL_WORKER_API + "/api/deep-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            zone: zone,
            metier: metier,
            pays: (zone === "monde") ? lieu : "",
            ville: (zone === "guinee" && n !== "guinee" && n !== "guinea") ? lieu : ""
        }),
        signal: AbortSignal.timeout(120000)
    });
    if(!reponse.ok) throw new Error("HTTP " + reponse.status);
    let data = await reponse.json();
    return data.jobs || [];
}

function riInstaller(){

    let section = document.getElementById("resultats");
    if(!section || document.getElementById("rechercheIndependante")) return;

    let bloc = document.createElement("div");
    bloc.id = "rechercheIndependante";
    bloc.style.cssText = "background:#fff;border:2px solid #1565c0;border-radius:12px;padding:14px;margin:12px 0;";

    let champ = "width:100%;box-sizing:border-box;padding:10px;margin:6px 0;font-size:1em;";

    bloc.innerHTML = `
    <h3 style="margin-top:0;">🔎 Recherche indépendante</h3>
    <p><small>Cherche un métier sur toutes les sources, sans tenir compte de votre profil ni des offres déjà trouvées. Les résultats sont gardés 24 h puis disparaissent.</small></p>
    <input id="riMetier" list="riMetiers" type="text" placeholder="Métier recherché (ex : comptable, data entry…)" style="${champ}" onkeydown="if(event.key==='Enter'){riChercher();}">
    <datalist id="riMetiers">${(typeof METIERS_POPULAIRES !== "undefined" ? METIERS_POPULAIRES : []).map(m => `<option value="${texteSecurise(m)}">`).join("")}</datalist>
    <input id="riLieu" type="text" placeholder="Lieu ou pays (facultatif, ex : Guinée, Conakry)" style="${champ}" onkeydown="if(event.key==='Enter'){riChercher();}">
    <select id="riNiveau" style="${champ}">
        <option value="0">🎓 Tous les niveaux d'études</option>
        <option value="2">Sans diplôme ou BEPC maximum</option>
        <option value="3">Bac maximum</option>
        <option value="4">Bac+2 maximum</option>
        <option value="5">Licence (Bac+3) maximum</option>
    </select>
    <label style="display:block;margin:6px 0;"><input id="riTele" type="checkbox"> 🌍 Télétravail seulement</label>
    <label style="display:block;margin:6px 0;"><input id="riDeep" type="checkbox"> 🤖 Ajouter la recherche approfondie IA <small>(30 à 60 s, utilise des crédits de recherche)</small></label>
    <button id="riBouton" type="button" onclick="riChercher()">🔎 Lancer la recherche</button>
    <div id="riStatut" style="margin-top:8px;"></div>
    <div id="riResultats"></div>
    `;

    section.insertBefore(bloc, section.firstChild);
    riAfficher();

}

async function riChercher(){

    if(riEnCours) return;

    let metier = (document.getElementById("riMetier").value || "").trim();
    let lieu = (document.getElementById("riLieu").value || "").trim();
    let niveauMax = Number(document.getElementById("riNiveau").value) || 0;
    let teleSeul = document.getElementById("riTele").checked;
    let deep = document.getElementById("riDeep").checked;
    let statut = document.getElementById("riStatut");
    let bouton = document.getElementById("riBouton");

    if(normaliserTexte(metier).length < 3){
        statut.innerHTML = "⚠️ Tapez d'abord le métier recherché (3 lettres minimum).";
        return;
    }

    if(!URL_WORKER_API){
        statut.innerHTML = "⚠️ Le Worker n'est pas configuré : recherche impossible.";
        return;
    }

    let groupes = analyserRequete(metier);
    if(groupes.length === 0){
        statut.innerHTML = "⚠️ Je n'ai pas compris ce métier. Essayez un autre mot.";
        return;
    }

    riEnCours = true;
    bouton.disabled = true;
    statut.innerHTML = deep
        ? "🔎 Recherche en cours, avec l'IA : 30 à 60 secondes, ne quittez pas la page…"
        : "🔎 Recherche en cours sur toutes les sources (jusqu'à 25 secondes)…";

    try{

        let variantes = [...new Set(groupes.flat())].slice(0, 12).join(",");
        let promesseSources = fetch(
            URL_WORKER_API + "/api/jobs?q=" + encodeURIComponent(metier) +
            "&variantes=" + encodeURIComponent(variantes),
            { signal: AbortSignal.timeout(25000) }
        ).then(async (reponse) => {
            if(!reponse.ok) throw new Error("HTTP " + reponse.status);
            let data = await reponse.json();
            return data.jobs || [];
        });
        let promesseIA = deep ? riRechercheIA(metier, lieu) : Promise.resolve([]);

        let [rSources, rIA] = await Promise.allSettled([promesseSources, promesseIA]);
        let jobsIA = (rIA.status === "fulfilled") ? rIA.value : [];
        if(rSources.status !== "fulfilled" && jobsIA.length === 0){
            throw rSources.reason;
        }
        let jobs = (rSources.status === "fulfilled") ? rSources.value : [];
        let noteIA = "";
        if(deep){
            noteIA = (rIA.status === "fulfilled")
                ? "🤖 Recherche IA : " + jobsIA.length + " annonce(s) trouvée(s) avant filtres."
                : "⚠️ La recherche IA a échoué (" + ((rIA.reason && rIA.reason.message) || rIA.reason) + ").";
        }

        // 1) Classement par métier (tous les mots, sinon au moins un)
        let notees = jobs.map(o => {
            let t = textesOffre(o);
            let points = groupes.map(g => pointsGroupe(t, g));
            return {
                offre: o,
                trouves: points.filter(p => p > 0).length,
                score: points.reduce((a, b) => a + b, 0)
            };
        });
        let retenues = notees.filter(x => x.trouves === groupes.length && x.score > 0)
                             .sort((a, b) => b.score - a.score);
        let partiel = false;
        if(retenues.length === 0 && groupes.length >= 2){
            retenues = notees.filter(x => x.trouves > 0)
                             .sort((a, b) => (b.trouves - a.trouves) || (b.score - a.score));
            partiel = true;
        }
        let liste = retenues.map(x => x.offre);
        let etapes = { brut: jobs.length, metier: liste.length };

        // 2) Filtres saisis
        let aujourdhui = new Date().toISOString().slice(0, 10);
        liste = liste.filter(o => !o.dateLimite || o.dateLimite >= aujourdhui);
        etapes.date = liste.length;
        if(lieu) liste = liste.filter(o => riCorrespondLieu(o, lieu));
        etapes.lieu = liste.length;
        if(teleSeul) liste = liste.filter(o => o.remote);
        etapes.tele = liste.length;
        if(niveauMax){
            liste = liste.filter(o => riNiveauOk(o, niveauMax));
        }
        etapes.niveau = liste.length;

        // 2bis) Offres de la recherche IA : mêmes filtres (date, niveau, télétravail), placées en tête
        if(jobsIA.length){
            jobsIA = jobsIA.filter(o => !o.dateLimite || o.dateLimite >= aujourdhui);
            if(niveauMax) jobsIA = jobsIA.filter(o => riNiveauOk(o, niveauMax));
            if(teleSeul) jobsIA = jobsIA.filter(o => /remote|t[ée]l[ée]travail|[àa] distance/i.test(o.tags || ""));
            liste = jobsIA.concat(liste);
        }

        // 2ter) Annonces qui demandent des frais (même règle que la recherche du profil)
        liste = liste.filter(o => !detecterFrais(
            [o.metier, o.entreprise, o.lieu, o.tags, o.resume, o.description,
             o.exigences, o.requirements].filter(Boolean).join(" ")
        ));

        etapes.frais = liste.length;

        // 3) Doublons
        let vues = new Set();
        liste = liste.filter(o => {
            let c = cleOffreRecherche(o);
            if(vues.has(c)) return false;
            vues.add(c);
            return true;
        });

        let gardees = liste.slice(0, 150).map(riAlleger);

        try{
            localStorage.setItem(RI_CLE, JSON.stringify({
                le: Date.now(), metier: metier, lieu: lieu, niveauMax: niveauMax,
                teleSeul: teleSeul, partiel: partiel, deep: deep, noteIA: noteIA, jobs: gardees
            }));
        }catch(e){
            console.warn("Stockage de la recherche indépendante impossible :", e);
            statut.innerHTML = "⚠️ Le téléphone n'a pas assez de place pour garder les résultats.";
            riEnCours = false;
            bouton.disabled = false;
            return;
        }

        riToutes = false;
        statut.innerHTML = "";
        riAfficher();
        if(deep){ try{ chargerCompteurCredits(true); }catch(e){} }
        try{
            riExpliquer(etapes, {
                metier: metier, lieu: lieu, final: gardees.length, partiel: partiel,
                noteIA: noteIA, echecSources: rSources.status !== "fulfilled"
            });
        }catch(x){ console.warn("Explication impossible :", x); }

    }catch(e){

        console.error("Erreur recherche indépendante :", e);
        journaliser("recherche indépendante", false, "Échec : " + expliquerErreurReseau(e));
        assistantDit("❌ La recherche indépendante a échoué : " + expliquerErreurReseau(e) + ". Réessayez dans un moment.");
        statut.innerHTML = "❌ La recherche a échoué (" + texteSecurise(e.message || e) + "). Réessayez dans un moment.";

    }

    riEnCours = false;
    bouton.disabled = false;

}

function riAfficher(){

    let zone = document.getElementById("riResultats");
    if(!zone) return;

    let d = riLireStockage();

    if(!d){
        zone.innerHTML = "";
        return;
    }

    let reste = RI_DUREE_MS - (Date.now() - d.le);
    let h = Math.floor(reste / 3600000);
    let m = Math.max(1, Math.floor((reste % 3600000) / 60000));

    let criteres = ["« " + texteSecurise(d.metier) + " »"];
    if(d.lieu) criteres.push("📍 " + texteSecurise(d.lieu));
    if(d.teleSeul) criteres.push("🌍 télétravail");
    if(d.niveauMax) criteres.push("🎓 niveau ≤ " + (NIVEAUX_ETUDES[d.niveauMax] || d.niveauMax));

    let entete = `<p><b>${d.jobs.length} offre(s)</b> pour ${criteres.join(" · ")}<br>` +
        `<small>⏳ Disparaît dans ${h} h ${m} min</small></p>` +
        (d.noteIA ? `<p><small>${texteSecurise(d.noteIA)}</small></p>` : "") +
        (d.partiel ? `<p><small>⚠️ Aucune offre ne contient tous vos mots : voici celles qui en contiennent au moins un.</small></p>` : "") +
        `<button type="button" style="background:#fff;color:#c62828;border:1px solid #c62828;margin-bottom:8px;" onclick="riEffacer()">🗑 Effacer ces résultats</button>`;

    if(d.jobs.length === 0){
        zone.innerHTML = entete + "<p>😔 Aucune offre ne correspond. Essayez un seul mot, ou retirez un filtre (lieu, niveau, télétravail).</p>";
        return;
    }

    let n = riToutes ? d.jobs.length : Math.min(10, d.jobs.length);
    let cartes = d.jobs.slice(0, n).map((o, i) => riCarte(o, i)).join("");
    let plus = (!riToutes && d.jobs.length > n)
        ? `<button type="button" onclick="riToutes=true;riAfficher();">▼ Voir ${d.jobs.length - n} offre(s) de plus</button>` : "";

    zone.innerHTML = entete + cartes + plus;

}

function riCarte(o, i){

    let e = texteSecurise;
    let niveau = 0;
    try{ niveau = niveauRequisOffre(o) || 0; }catch(x){}

    return `
    <div class="offre">
    <h3>${e(o.metier)}</h3>
    <p>🏢 ${e(o.entreprise)}</p>
    <p>📍 ${e(o.lieu)}</p>
    ${o.remote ? `<p><span class="badge-remote">🌍 Télétravail</span></p>` : ""}
    ${o.source ? `<p>🌐 Source : ${e(o.source)}</p>` : ""}
    ${o.deep ? `<p><small>🤖 Trouvée par la recherche IA : vérifiez l'annonce d'origine avant de postuler.</small></p>` : ""}
    <p>🎓 ${niveau ? "Niveau demandé : " + e(NIVEAUX_ETUDES[niveau] || niveau) : "Niveau d'études : non précisé"}</p>
    ${o.contrat ? `<p>📄 Contrat : ${e(o.contrat)}</p>` : ""}
    ${o.salaire ? `<p>💰 Salaire : ${e(o.salaire)}</p>` : ""}
    ${o.dateLimite ? `<p><small>⏳ Date limite : ${e(o.dateLimite)}</small></p>` : ""}
    ${o.resume ? `<p><small>${e(o.resume)}</small></p>` : ""}
    <button type="button" style="background:#fff;color:#1565c0;border:2px solid #1565c0;margin-bottom:8px;" onclick="riLireOffre(${i})">👁 Lire l'offre</button>
    <button type="button" onclick="riPreparer(${i})">🚀 Préparer cette candidature</button>
    </div>`;

}

function riOffre(i){
    let d = riLireStockage();
    if(!d || !d.jobs[i]){
        alert("Ces résultats ont expiré (24 h). Relancez la recherche.");
        riAfficher();
        return null;
    }
    return d.jobs[i];
}

function riLireOffre(i){
    let o = riOffre(i);
    if(!o) return;
    let lien = (o.contact || o.lien || "").trim();
    if(o.mode !== "email" && /^https?:\/\//i.test(lien)){
        try{ marquerOffreLue(o); }catch(e){}
        if(!window.open(lien, "_blank")){ window.location.href = lien; }
    } else {
        afficherPanneauOffre(o);
    }
}

// Copie l'offre choisie dans la liste principale seulement à ce moment-là
// (pour pouvoir préparer CV et lettre) ; le reste des résultats reste à part.
function riPreparer(i){
    let o = riOffre(i);
    if(!o) return;
    let copie = JSON.parse(JSON.stringify(o));
    let cle = cleOffreRecherche(copie);
    let existante = offres.find(x => cleOffreRecherche(x) === cle);
    if(!existante){
        ajouterOffresRecherche([copie]);
        existante = offres.find(x => cleOffreRecherche(x) === cle);
    }
    if(existante){
        choisirOffre(existante.id);
    } else {
        alert("Impossible de préparer cette offre.");
    }
}

function riEffacer(){
    if(!confirm("Effacer les résultats de la recherche indépendante ?")) return;
    try{ localStorage.removeItem(RI_CLE); }catch(e){}
    riToutes = false;
    riAfficher();
}

if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", riInstaller);
} else {
    riInstaller();
}
// Les résultats disparaissent d'eux-mêmes après 24 h, même si l'appli reste ouverte
setInterval(() => { if(!riLireStockage()) riAfficher(); }, 60000);
document.addEventListener("visibilitychange", () => { if(!document.hidden) riAfficher(); });


//////////////////////////////////////////////////////
// 💬 CONVERSATION DE L'ASSISTANT
//////////////////////////////////////////////////////
// L'assistant explique en français, comme dans une conversation, ce qui
// s'est passé après chaque action (surtout quand il n'y a rien à voir à
// l'écran), et l'utilisateur peut lui poser des questions. Les réponses
// libres viennent du Worker (/api/assistant-chat) à partir du journal des
// dernières actions ; si le Worker ne répond pas, une réponse locale
// construite avec le même journal est donnée.
const JOURNAL_CLE = "journalAssistant";
const CONV_CLE = "conversationAssistant";
const CONV_MAX_MESSAGES = 30;
const JOURNAL_MAX = 40;
let convDernierTexte = "";
let convDernierTemps = 0;
let convEnCours = false;
let dernierDiagnosticSources = [];

function convLire(cle){
    try{ let v = JSON.parse(localStorage.getItem(cle)); return Array.isArray(v) ? v : []; }
    catch(e){ return []; }
}
function convEcrire(cle, liste, max){
    try{ localStorage.setItem(cle, JSON.stringify(liste.slice(-max))); }catch(e){}
}

// Garde une trace courte de chaque action (sert aux explications et aux réponses)
function journaliser(action, ok, resume){
    let j = convLire(JOURNAL_CLE);
    j.push({ t: Date.now(), action: String(action).slice(0, 60), ok: !!ok, resume: String(resume || "").slice(0, 300) });
    convEcrire(JOURNAL_CLE, j, JOURNAL_MAX);
}

// L'assistant « dit » quelque chose dans la conversation
function assistantDit(texte, opts){
    opts = opts || {};
    texte = String(texte || "").trim();
    if(!texte) return;
    // évite de répéter exactement le même message en rafale
    if(texte === convDernierTexte && (Date.now() - convDernierTemps) < 30000) return;
    convDernierTexte = texte;
    convDernierTemps = Date.now();

    let conv = convLire(CONV_CLE);
    conv.push({ role: "assistant", texte: texte, t: Date.now() });
    convEcrire(CONV_CLE, conv, CONV_MAX_MESSAGES);
    convAfficher();
    if(!opts.sansAlerte) convAlerte(texte);
}

// Petite bulle en bas d'écran quand l'assistant parle et que l'onglet Assistant n'est pas ouvert
function convAlerte(texte){
    let section = document.getElementById("assistant");
    if(section && section.style.display !== "none") return;
    let ancienne = document.getElementById("convToast");
    if(ancienne) ancienne.remove();
    let t = document.createElement("div");
    t.id = "convToast";
    t.style.cssText = "position:fixed;left:12px;right:12px;bottom:92px;z-index:9999;background:#1565c0;color:#fff;padding:12px 14px;border-radius:12px;box-shadow:0 2px 10px rgba(0,0,0,.3);font-size:0.95em;";
    let court = texte.length > 110 ? texte.slice(0, 107) + "…" : texte;
    t.innerHTML = "💬 " + texteSecurise(court) + "<br><small>Touchez pour lire la suite</small>";
    t.onclick = () => { t.remove(); afficherOnglet("assistant"); setTimeout(convDefiler, 100); };
    document.body.appendChild(t);
    setTimeout(() => { if(t.parentNode) t.remove(); }, 9000);
}

function convDefiler(){
    let z = document.getElementById("convMessages");
    if(z) z.scrollTop = z.scrollHeight;
}

function convBulle(m){
    let moi = m.role === "user";
    let style = moi
        ? "background:#e8f5e9;margin-left:18%;text-align:right;"
        : "background:#e3f2fd;margin-right:18%;";
    let html = texteSecurise(m.texte).replace(/\n/g, "<br>");
    return `<div style="${style}padding:9px 12px;border-radius:12px;margin:6px 0;line-height:1.35;">${moi ? "" : "🤖 "}${html}</div>`;
}

function convAfficher(){
    let z = document.getElementById("convMessages");
    if(!z) return;
    let conv = convLire(CONV_CLE);
    z.innerHTML = conv.map(convBulle).join("") + (convEnCours ? `<div style="background:#e3f2fd;margin-right:18%;padding:9px 12px;border-radius:12px;margin:6px 0;">🤖 …</div>` : "");
    convDefiler();
}

function convInstaller(){
    let section = document.getElementById("assistant");
    if(!section || document.getElementById("convPanneau")) return;

    let panneau = document.createElement("div");
    panneau.id = "convPanneau";
    panneau.style.cssText = "background:#fff;border:2px solid #1565c0;border-radius:12px;padding:12px;margin:14px 0;";
    let puce = "background:#fff;color:#1565c0;border:1px solid #1565c0;border-radius:16px;padding:6px 10px;margin:3px 3px 3px 0;font-size:0.9em;width:auto;";
    panneau.innerHTML = `
    <h3 style="margin:0 0 6px 0;">💬 Parlez à l'assistant</h3>
    <div id="convMessages" style="max-height:45vh;overflow-y:auto;"></div>
    <div style="margin:6px 0;">
        <button type="button" style="${puce}" onclick="convQuestionRapide('Que s\\'est-il passé ?')">Que s'est-il passé ?</button>
        <button type="button" style="${puce}" onclick="convQuestionRapide('Pourquoi je n\\'ai aucune offre ?')">Pourquoi aucune offre ?</button>
        <button type="button" style="${puce}" onclick="convQuestionRapide('Comment élargir ma recherche ?')">Élargir ma recherche</button>
    </div>
    <input id="convSaisie" type="text" maxlength="400" placeholder="Posez votre question…" style="width:100%;box-sizing:border-box;padding:10px;font-size:1em;" onkeydown="if(event.key==='Enter'){convEnvoyer();}">
    <button id="convEnvoyer" type="button" onclick="convEnvoyer()" style="margin-top:6px;">Envoyer</button>
    `;
    section.appendChild(panneau);

    if(convLire(CONV_CLE).length === 0){
        let conv = [{ role: "assistant", t: Date.now(), texte:
            "Bonjour ! Ici je vous explique ce que je fais et pourquoi, surtout quand quelque chose ne marche pas ou qu'il n'y a rien à voir à l'écran. Vous pouvez aussi me poser une question." }];
        convEcrire(CONV_CLE, conv, CONV_MAX_MESSAGES);
    }
    convAfficher();
}

function convQuestionRapide(q){
    let c = document.getElementById("convSaisie");
    if(c) c.value = q;
    convEnvoyer();
}

// Cause lisible d'une erreur réseau
function expliquerErreurReseau(e){
    let msg = String((e && e.message) || e || "");
    let nom = e && e.name;
    let http = msg.match(/HTTP (\d{3})/);
    if(http){
        let c = Number(http[1]);
        if(c === 429) return "le serveur reçoit trop de demandes en ce moment (HTTP 429), il faut attendre quelques minutes";
        if(c === 403 || c === 401) return "le serveur a refusé la demande (HTTP " + c + ")";
        if(c === 404) return "l'adresse du serveur est introuvable (HTTP 404) : le service a peut-être changé";
        if(c >= 500) return "le serveur a un problème de son côté (HTTP " + c + ")";
        return "le serveur a refusé la demande (HTTP " + c + ")";
    }
    if(nom === "TimeoutError" || nom === "AbortError" || /timeout|timed out|abort/i.test(msg)){
        return "le serveur a mis trop de temps à répondre";
    }
    if(/failed to fetch|networkerror|load failed|network request failed/i.test(msg)){
        return "pas de connexion internet (ou le serveur est injoignable)";
    }
    return msg ? msg.slice(0, 120) : "cause inconnue";
}

function convSourcesEnEchec(){
    let ech = (dernierDiagnosticSources || []).filter(d => d && d.erreur);
    if(!ech.length) return "";
    return ech.slice(0, 4).map(d => d.source + " (" + String(d.erreur).slice(0, 70) + ")").join(" ; ") +
           (ech.length > 4 ? " et " + (ech.length - 4) + " autre(s)" : "");
}

// 🔎 Explication après une recherche d'offres du profil
function expliquerResultatRecherche(c){
    let l = [];
    if(c.aucune){
        l.push("Je n'ai trouvé aucune offre pour « " + (c.metier || "votre recherche") + " » : sur " + c.brut + " annonce(s) reçue(s), aucune ne contient ce métier (ni ses équivalents en anglais).");
    } else {
        l.push("J'ai reçu " + c.brut + " annonce(s), dont " + c.apresMetier + " correspondent à « " + (c.metier || "votre recherche") + " ».");
        let ecart = [];
        if(c.frais) ecart.push(c.frais + " demandaient des frais de candidature");
        if(c.niveau) ecart.push(c.niveau + " exigeaient un diplôme supérieur au vôtre");
        if(c.experience) ecart.push(c.experience + " demandaient plus d'expérience que votre profil ou n'étaient pas accessibles depuis votre pays");
        if(ecart.length) l.push("J'en ai écarté : " + ecart.join(" ; ") + ".");
        if(c.nouvelles > 0){
            l.push("Résultat : " + c.nouvelles + " nouvelle(s) offre(s) pour vous.");
        } else {
            l.push("Résultat : aucune nouvelle offre" + (c.doublons > 0 ? " (" + c.doublons + " étaient déjà dans votre liste)." : " : tout ce qui restait était déjà connu."));
        }
    }
    let echecs = convSourcesEnEchec();
    if(echecs) l.push("Sources qui n'ont pas répondu : " + echecs + ".");
    if(c.aucune){
        l.push("💡 Essayez un métier plus général dans votre profil, ou utilisez la 🔎 Recherche indépendante (onglet Offres).");
    } else if(c.nouvelles === 0 && c.niveau > 0){
        l.push("💡 Si vous acceptez des offres plus exigeantes, vous pouvez changer le niveau d'études dans votre profil.");
    }
    journaliser("recherche d'offres", c.nouvelles > 0, l.join(" "));
    assistantDit(l.join("\n"));
}

// 🔎 Explication après la recherche indépendante
function riExpliquer(e, c){
    let l = [];
    let prec = e.brut;
    let pertes = [];
    [["metier", null], ["date", "expirée(s)"], ["lieu", "hors du lieu « " + (c.lieu || "") + " »"],
     ["tele", "pas en télétravail"], ["niveau", "au-dessus du niveau d'études choisi"], ["frais", "avec des frais de candidature"]
    ].forEach(([cle, libelle]) => {
        if(typeof e[cle] !== "number") return;
        if(libelle && e[cle] < prec) pertes.push((prec - e[cle]) + " " + libelle);
        prec = e[cle];
    });

    if(c.final === 0){
        if(e.metier === 0){
            l.push("Je n'ai rien trouvé pour « " + c.metier + " » : sur " + e.brut + " annonce(s) lues, aucune ne contient ce métier ou ses équivalents.");
            l.push("💡 Essayez un seul mot (ex : « comptable ») ou cochez la recherche approfondie IA.");
        } else {
            l.push("Rien à vous montrer : sur " + e.brut + " annonce(s), " + e.metier + " correspondent à « " + c.metier + " », mais mes filtres les ont toutes écartées" + (pertes.length ? " : " + pertes.join(", ") : "") + ".");
            l.push("💡 Retirez un filtre (lieu, niveau d'études ou télétravail) pour voir plus de résultats.");
        }
    } else {
        l.push("Recherche terminée : " + c.final + " offre(s) pour « " + c.metier + " ».");
        if(pertes.length) l.push("Écartées : " + pertes.join(", ") + ".");
        if(c.partiel) l.push("Aucune offre ne contenait tous vos mots, j'ai gardé celles qui en contiennent au moins un.");
    }
    if(c.noteIA && /échoué/.test(c.noteIA)) l.push(c.noteIA);
    if(c.echecSources) l.push("Les sources habituelles n'ont pas répondu : je n'ai que les résultats de la recherche IA.");
    journaliser("recherche indépendante", c.final > 0, l.join(" "));
    assistantDit(l.join("\n"), { sansAlerte: c.final > 0 && !c.echecSources });
}

// 🤖 Explication quand la recherche approfondie IA ne garde rien
function expliquerRechercheIAVide(data){
    let diag = (data && data.diagnostic) || [];
    let lues = diag.find(d => d.etape === "lecture");
    let moteur = diag.find(d => d.etape === "moteur de recherche utilisé");
    let rejets = diag.filter(d => String(d.etape || "").indexOf("rejet") === 0).map(d => String(d.compte || ""));
    let groupes = {};
    rejets.forEach(r => {
        let k = /pertinence/.test(r) ? "pas assez liées à votre métier"
              : /expir|ancienne|trop ancienne/.test(r) ? "trop anciennes ou déjà expirées"
              : /frais/.test(r) ? "demandaient des frais"
              : /pas une annonce|fiche candidat/.test(r) ? "n'étaient pas de vraies annonces (articles, listes, fiches)"
              : /diplôme exigé/.test(r) ? "exigeaient un diplôme supérieur"
              : /Guinée/.test(r) ? "venaient de Guinée (autre bouton)"
              : "écartées pour d'autres raisons";
        groupes[k] = (groupes[k] || 0) + 1;
    });
    let l = [];
    if(lues && Number(lues.compte) === 0){
        l.push("La recherche IA n'a trouvé aucune page à lire (moteur : " + ((moteur && moteur.compte) || "aucun") + "). Les crédits de recherche sont peut-être épuisés, ou le moteur est en panne.");
    } else {
        l.push("La recherche IA a lu " + (lues ? lues.compte : "plusieurs") + " page(s) mais n'a gardé aucune annonce.");
        let top = Object.keys(groupes).sort((a, b) => groupes[b] - groupes[a]).slice(0, 3)
                        .map(k => groupes[k] + " " + k).join(" ; ");
        if(top) l.push("Raisons principales (sur les rejets que je vois) : " + top + ".");
        l.push("💡 Réessayez avec un métier formulé autrement, ou plus tard : de nouvelles annonces sortent chaque jour.");
    }
    journaliser("recherche IA", false, l.join(" "));
    assistantDit(l.join("\n"));
}

// Réponse sans serveur, construite avec le journal
function reponseLocaleAssistant(){
    let j = convLire(JOURNAL_CLE);
    if(!j.length) return "Je n'ai encore rien fait depuis l'ouverture de l'application. Lancez une recherche, puis posez-moi votre question.";
    let der = j.slice(-3).reverse().map(x => {
        let min = Math.max(1, Math.round((Date.now() - x.t) / 60000));
        return "• il y a " + min + " min — " + x.action + " (" + (x.ok ? "réussi" : "échec") + ") : " + x.resume;
    });
    return "Je n'arrive pas à joindre mon service de réponse en ce moment, mais voici ce que je sais de mes dernières actions :\n" + der.join("\n");
}

async function convEnvoyer(){
    if(convEnCours) return;
    let champ = document.getElementById("convSaisie");
    let question = (champ && champ.value || "").trim().slice(0, 400);
    if(!question) return;

    // limite : 15 questions par heure
    let recentes = convLire("convQuestions").filter(t => Date.now() - t < 3600000);
    if(recentes.length >= 15){
        assistantDit("Vous avez posé beaucoup de questions : je me repose un peu. Réessayez dans quelques minutes.", { sansAlerte: true });
        return;
    }
    recentes.push(Date.now());
    convEcrire("convQuestions", recentes, 50);

    champ.value = "";
    let conv = convLire(CONV_CLE);
    conv.push({ role: "user", texte: question, t: Date.now() });
    convEcrire(CONV_CLE, conv, CONV_MAX_MESSAGES);
    convEnCours = true;
    convAfficher();

    let texte = "";
    try{
        let profil = null;
        try{ profil = JSON.parse(localStorage.getItem("profil")); }catch(e){}
        let resume = profil ? {
            metier: profil.metier || "", pays: profil.pays || "", ville: profil.ville || "",
            niveau: (typeof libelleNiveauProfil === "function") ? libelleNiveauProfil(profil) : "",
            preference: profil.preference || ""
        } : null;
        let journal = convLire(JOURNAL_CLE).slice(-12).map(x => ({
            ilYaMin: Math.max(1, Math.round((Date.now() - x.t) / 60000)),
            action: x.action, reussi: x.ok, resume: x.resume
        }));
        let reponse = await fetch(URL_WORKER_API + "/api/assistant-chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ question: question, journal: journal, profil: resume, nbOffres: offres.length }),
            signal: AbortSignal.timeout(30000)
        });
        if(!reponse.ok) throw new Error("HTTP " + reponse.status);
        let data = await reponse.json();
        texte = String(data.reponse || "").trim();
        if(!texte) throw new Error("réponse vide");
    }catch(e){
        console.error("Conversation :", e);
        texte = reponseLocaleAssistant();
    }

    convEnCours = false;
    let conv2 = convLire(CONV_CLE);
    conv2.push({ role: "assistant", texte: texte, t: Date.now() });
    convEcrire(CONV_CLE, conv2, CONV_MAX_MESSAGES);
    convAfficher();
}

// Erreurs techniques inattendues : on les garde au journal et on le dit simplement
let convDerniereErreur = 0;
window.addEventListener("error", (ev) => {
    let msg = String((ev && ev.message) || "");
    if(!msg || /^Script error/i.test(msg) || /ResizeObserver/i.test(msg)) return;
    journaliser("erreur technique", false, msg.slice(0, 200));
    if(Date.now() - convDerniereErreur > 120000){
        convDerniereErreur = Date.now();
        assistantDit("Une erreur technique est survenue dans l'application : ce que vous venez de faire n'a peut-être pas abouti. Réessayez ; si cela recommence, posez-moi la question ici.");
    }
});
window.addEventListener("unhandledrejection", (ev) => {
    let r = ev && ev.reason;
    let msg = String((r && r.message) || r || "");
    if(!msg) return;
    journaliser("erreur technique", false, msg.slice(0, 200));
});

if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", convInstaller);
} else {
    convInstaller();
}
