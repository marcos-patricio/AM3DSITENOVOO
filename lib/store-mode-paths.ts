export function commercialPath(path: string): boolean {
  return ['/produtos','/catalogo','/categorias','/carrinho','/checkout','/orcamento','/projetos','/como-funciona',
    '/api/cart','/api/orders','/api/coupons','/api/quotes','/api/checkout','/api/products','/api/products-search']
    .some(prefix => path === prefix || path.startsWith(`${prefix}/`));
}
