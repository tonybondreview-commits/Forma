// Forma usa solo notifiche locali (promemoria). Il permesso per le notifiche push
// richiede un account sviluppatore Apple a pagamento e blocca il sideload con un Apple ID gratuito:
// lo togliamo dopo che expo-notifications lo ha aggiunto.
const { withEntitlementsPlist } = require('expo/config-plugins');
module.exports = function withoutPush(config) {
  return withEntitlementsPlist(config, (cfg) => {
    delete cfg.modResults['aps-environment'];
    return cfg;
  });
};
