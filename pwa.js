if (window.isSecureContext && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(error => {
            console.warn('Cannot enable Hexa offline support.', error);
        });
    });
}
