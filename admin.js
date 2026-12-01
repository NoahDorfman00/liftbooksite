// /admin: one sign-in for both halves of the admin page — the link-clicks
// dashboard (drawn by clicks.js) and the contact messages. Admin account
// only: the database rules refuse everyone else, and a refused read signs
// the visitor straight back out. Add ?demo to preview the dashboard with
// made-up data, without signing in.

(function () {
    const FIREBASE_CONFIG = {
        apiKey: "AIzaSyDzF2iZACmgD9uwJRKipGbLgGqh0b9Bkx8",
        authDomain: "liftbook-695fc.firebaseapp.com",
        databaseURL: "https://liftbook-695fc-default-rtdb.firebaseio.com",
        projectId: "liftbook-695fc",
        storageBucket: "liftbook-695fc.firebasestorage.app",
        messagingSenderId: "186341079070",
        appId: "1:186341079070:web:0f0a565f038132a8f5d60f"
    };
    const SUBJECTS = { bug: 'Bug Report', feature: 'Feature Request', question: 'Question', other: 'Other' };

    const $ = (id) => document.getElementById(id);
    const el = (tag, className, text) => {
        const n = document.createElement(tag);
        if (className) n.className = className;
        if (text != null) n.textContent = text;
        return n;
    };

    $('year').textContent = String(new Date().getFullYear());

    function showLogin(message) {
        $('admin-section').style.display = 'none';
        $('logout-btn').style.display = 'none';
        $('login-section').style.display = 'block';
        $('login-message').textContent = message || '';
        $('login-message').className = 'form-message' + (message ? ' error' : '');
    }

    function showAdmin() {
        $('login-section').style.display = 'none';
        $('admin-section').style.display = 'block';
    }

    // ---- contact messages -------------------------------------------------

    let messages = {};  // id -> message, as stored
    let database = null;

    function quiet(text) {
        $('messages-container').replaceChildren(el('p', 'quiet', text));
    }

    // Everything from a message goes in as text: anyone can submit the
    // contact form, so none of it is trusted as markup.
    function renderMessages() {
        const all = Object.keys(messages).map((id) => Object.assign({ id }, messages[id]));
        const open = all.filter((m) => !m.attended).length;
        $('messages-summary').textContent = all.length
            ? open + ' unattended of ' + all.length + ', from the contact page.'
            : 'Messages sent from the contact page.';
        if (!all.length) return quiet('No messages yet.');

        const showAttended = $('show-attended').checked;
        const type = $('filter-type').value;
        const list = all
            .filter((m) => showAttended || !m.attended)
            .filter((m) => type === 'all' || m.subject === type)
            .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        if (!list.length) return quiet('No messages to display.');

        $('messages-container').replaceChildren(...list.map((m) => {
            const card = el('div', 'message-card' + (m.attended ? ' attended' : ''));

            const who = el('div');
            who.append(el('strong', null, m.name || ''), ' <' + (m.email || '') + '>',
                el('span', 'message-subject', SUBJECTS[m.subject] || m.subject || ''));
            if (m.attended) who.append(el('span', 'attended-badge', 'Attended'));
            const header = el('div', 'message-header');
            header.append(who, el('div', 'message-date', m.timestamp ? new Date(m.timestamp).toLocaleString() : ''));

            const body = el('div', 'message-body', m.message || '');
            body.style.whiteSpace = 'pre-wrap';

            const toggle = el('button', m.attended ? 'unmark-attended-btn' : 'mark-attended-btn',
                m.attended ? 'Mark as Unattended' : 'Mark as Attended');
            toggle.addEventListener('click', () => {
                database.ref('contactMessages/' + m.id + '/attended').set(!m.attended)
                    .catch(() => alert('Error updating message. Please try again.'));
            });
            const remove = el('button', 'delete-message-btn', 'Delete');
            remove.addEventListener('click', () => {
                if (!confirm('Are you sure you want to delete this message? This action cannot be undone.')) return;
                database.ref('contactMessages/' + m.id).remove()
                    .catch(() => alert('Error deleting message. Please try again.'));
            });
            const actions = el('div', 'message-actions');
            actions.append(toggle, remove);

            card.append(header, body, actions);
            return card;
        }));
    }

    $('show-attended').addEventListener('change', renderMessages);
    $('filter-type').addEventListener('change', renderMessages);

    // ---- demo -------------------------------------------------------------

    if (new URLSearchParams(location.search).has('demo')) {
        showAdmin();
        window.LiftbookClicks.demo();
        $('messages-summary').textContent = 'Not shown in the demo.';
        quiet('Sign in to see contact messages.');
        return;
    }

    // ---- sign-in and live data --------------------------------------------

    if (typeof firebase === 'undefined') return showLogin('Could not load Firebase.');
    firebase.initializeApp(FIREBASE_CONFIG);
    const auth = firebase.auth();
    database = firebase.database();
    const clicksRef = database.ref('clicks');
    const messagesRef = database.ref('contactMessages');
    let listening = false;

    function stopListening() {
        if (!listening) return;
        clicksRef.off();
        messagesRef.off();
        listening = false;
    }

    // The database rules only let the admin account read
    function refused() {
        stopListening();
        auth.signOut();
        showLogin('That account does not have access.');
    }

    auth.onAuthStateChanged((user) => {
        if (!user) {
            stopListening();
            // keep a "no access" message that the refusal just put up
            return showLogin($('login-message').textContent);
        }
        $('logout-btn').style.display = '';
        listening = true;
        clicksRef.on('value', (snap) => {
            showAdmin();
            window.LiftbookClicks.setData(snap.val(),
                'Live · updated ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
        }, refused);
        messagesRef.on('value', (snap) => {
            messages = snap.val() || {};
            renderMessages();
        }, refused);
    });

    $('google-signin-btn').addEventListener('click', () => {
        showLogin('');
        auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch((e) => {
            showLogin(e.message || 'Sign-in failed.');
        });
    });
    $('logout-btn').addEventListener('click', () => {
        $('login-message').textContent = '';
        auth.signOut();
    });
})();
