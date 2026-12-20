import { buildProductQuery } from "@/lib/validation/product-query";
import fetchData from "@/lib/fetchDataFromApi";
import layoutSettings from "@/lib/layoutSettings";
import NoProductFound from "./NoProductFound";
import Paginations from "./Paginations";
import ProductCard from "./cards/ProductCard";
import type { AllProduct } from "@/types/product";

type CategoryPageProps = {
  searchParams: SearchParamsType;
  params: {
    category: string;
    shop: string;
  };
};

const ProductGrid = async ({ params, searchParams }: CategoryPageProps) => {
  try {
    const { shop, category } = params;
    
    const queryParams = buildProductQuery(
      searchParams,
      shop,
      category,
    );

    const res = await fetchData.get('/products', queryParams);
    const products = (res.data?.products || []) as AllProduct[];
    const totalCount = res.data?.pagination?.total ?? 0;
    const settings = layoutSettings?.[shop] || { productCardVariants: 'style-1' };

    if (products.length === 0) {
      return <NoProductFound />;
    }

    return (
      <>
        <div className="grid-layout pt-6">
          {products.map((product) => (
            <ProductCard
              product={product}
              variants={settings.productCardVariants}
              key={product._id}
            />
          ))}
        </div>
        <Paginations
          totalCount={totalCount}
          currentPage={res.data?.pagination?.page ?? Number(queryParams.page)}
          totalPages={res.data?.pagination?.pages ?? 0}
        />
      </>
    );
  } catch (error) {
    console.error("Error fetching products:", error);
    return <NoProductFound />;
  }
};

export default ProductGrid;
