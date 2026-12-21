// Réduction des cadres de séquence : clic sur une zone d'en-tête (<area data-fold>) et bouton « Tout déplier ».
function addFoldManager(vscode, settings) {
    let imgContainer = document.getElementById('image-container');
    if (imgContainer) {
        // Capture phase: runs before zoom, selection and drag listeners, which never see the event.
        let onEvent = e => {
            if (e.button != 0 || !e.target.dataset || e.target.dataset.fold === undefined) return;
            e.preventDefault();
            e.stopImmediatePropagation();
            if (e.type == 'click' && vscode) {
                vscode.postMessage({ action: 'toggleFold', id: Number(e.target.dataset.fold) });
            }
        };
        for (let type of ['mousedown', 'mouseup', 'click']) {
            imgContainer.addEventListener(type, onEvent, true);
        }
    }

    let btn = document.getElementById('btnUnfoldAll');
    if (btn) {
        btn.style.display = settings.hasFolds ? '' : 'none';
        btn.addEventListener('click', () => {
            if (vscode) vscode.postMessage({ action: 'unfoldAll' });
        });
    }
}
