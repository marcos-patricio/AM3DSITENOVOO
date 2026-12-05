export function authErrorMessage(code: string | null) {
  switch (code) {
    case 'admin_forbidden': return 'Esta conta não tem acesso administrativo. Sua sessão pública continua ativa.';
    case 'oauth_cancelled': return 'O acesso pelo Google foi cancelado. Você pode tentar novamente.';
    case 'pkce_missing': return 'Este link precisa do navegador onde o acesso foi iniciado. Para um e-mail de confirmação antigo, tente entrar com sua senha: o endereço pode já estar confirmado. Para recuperar a senha, solicite um novo e-mail. Para Google, inicie o acesso novamente neste navegador e permita cookies.';
    case 'auth_link_expired': return 'Este link expirou ou já foi utilizado. Se confirmou seu cadastro, tente entrar com sua senha. Para recuperar o acesso, solicite um novo e-mail de recuperação.';
    case 'auth_link_invalid': return 'Link de acesso incompleto ou inválido. Abra o endereço completo do e-mail mais recente ou solicite um novo link de recuperação.';
    default: return 'Não foi possível concluir o acesso. Tente entrar com sua senha ou solicite um novo link de recuperação.';
  }
}
