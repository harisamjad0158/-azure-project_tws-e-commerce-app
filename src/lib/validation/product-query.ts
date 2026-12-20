interface ProductQueryInput {
  page?: string;
  q?: string;
  sort?: string;
  order?: string;
  color?: string;
  minPrice?: string;
  maxPrice?: string;
}

export function buildProductQuery(
  input: ProductQueryInput,
  shop: string,
  category?: string,
): Record<string, string> {
  const query: Record<string, string> = {
    page: input.page || '1',
    shop_category: shop,
  };

  if (input.q?.trim()) {
    query.search = input.q.trim();
  }

  if (input.sort === 'popularity') {
    query.sort = 'rating:desc';
  } else if (input.sort && input.order) {
    query.sort = `${input.sort}:${input.order}`;
  }

  if (input.color?.trim()) {
    query.color = input.color.trim();
  }

  if (input.minPrice?.trim()) {
    query.minPrice = input.minPrice.trim();
  }

  if (input.maxPrice?.trim()) {
    query.maxPrice = input.maxPrice.trim();
  }

  if (category?.trim()) {
    query.categories = category.trim();
  }

  return query;
}
