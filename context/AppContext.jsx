'use client'
import { fetchStorefrontJSON } from '@/lib/storefront-request'
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { getPriceDetails } from '@/lib/product-pricing'
import { toStorefrontProduct } from '@/lib/storefront-product'
import repositoryShippingSettings from '@/config/shipping.json'
import { shippingCountries } from '@/lib/countries'
import repositoryHomepageSettings from '@/config/homepage.json'
import repositorySiteSettings from '@/config/site.json'

export const AppContext = createContext();

export const useAppContext = () => {
    return useContext(AppContext)
}

export const AppContextProvider = (props) => {

    const currency = process.env.NEXT_PUBLIC_CURRENCY
    const router = useRouter()

    const [products, setProducts] = useState([])
    const shippingSettings = props.initialShippingSettings || repositoryShippingSettings
    const homepageSettings = props.initialHomepageSettings || repositoryHomepageSettings
    const siteSettings = props.initialSiteSettings || repositorySiteSettings
    const checkoutCountries = shippingCountries.filter(([code]) => shippingSettings.availableCountries.includes(code))
    const handling = shippingSettings.handlingBusinessDays
    const transit = shippingSettings.transitBusinessDays
    const shippingEstimate = `estimated ${handling.minimum + transit.minimum}–${handling.maximum + transit.maximum} business days including preparation`
    const [storefrontNavigation, setStorefrontNavigation] = useState({ lengths: [], shapes: [], pages: [] })
    const [storefrontNavigationStatus, setStorefrontNavigationStatus] = useState('loading')
    const [productsStatus, setProductsStatus] = useState('idle')
    const [cartItems, setCartItems] = useState({})
    const [cartLoaded, setCartLoaded] = useState(false)

    useEffect(() => {
        try {
            const saved = window.localStorage.getItem('ginnynana-cart')
            if (saved) {
                const parsed = JSON.parse(saved)
                const migrated = Object.fromEntries(Object.entries(parsed).map(([key, value]) => {
                    if (typeof value === 'number') {
                        return [`${key}:`, { productId: String(key), variantId: '', length: '', shape: '', size: '', quantity: Math.max(0, Math.floor(Number(value) || 0)) }]
                    }
                    return [key, { ...value, quantity: Math.max(0, Math.floor(Number(value?.quantity) || 0)) }]
                }))
                setCartItems(migrated)
            }
        } catch (error) {
            console.error('Cart restore failed:', error)
        } finally {
            setCartLoaded(true)
        }
    }, [])

    useEffect(() => {
        if (!cartLoaded) return
        window.localStorage.setItem('ginnynana-cart', JSON.stringify(cartItems))
    }, [cartItems, cartLoaded])

    const productsRequested = useRef(false)
    // 商品目录体积大，只在需要时下载：购物车有内容或筛选页访问时。
    const ensureProducts = () => {
        if (productsRequested.current) return
        productsRequested.current = true
        fetchProductData(false)
    }

    const fetchProductData = async (refresh = true) => {
        setProductsStatus('loading')
        try {
            const { docs = [] } = await fetchStorefrontJSON('/api/storefront/products', Boolean(refresh))
            setProducts(docs.map(toStorefrontProduct))
            setProductsStatus('loaded')
        } catch (error) {
            console.error('Product loading failed:', error)
            setProducts([])
            setProductsStatus('error')
        }
    }

    const addToCart = async (itemId, variant, name) => {
        ensureProducts()
        const line = {
            productId: String(itemId),
            variantId: variant?.id ? String(variant.id) : '',
            length: variant?.length || '',
            shape: variant?.shape || '',
            size: variant?.size || '',
            quantity: 1,
        }
        const lineKey = `${line.productId}:${line.variantId || `${line.length}-${line.shape}-${line.size}`}`
        setCartItems((current) => ({
            ...current,
            [lineKey]: {
                ...line,
                quantity: Math.max(0, Math.floor(Number(current[lineKey]?.quantity) || 0)) + 1,
            },
        }))
    const productName = name || products.find((product) => product._id === line.productId)?.name || 'Product'
    toast.custom((toastState) => (
        <div style={{ width: 'min(360px, calc(100vw - 32px))', display: 'flex', alignItems: 'center', gap: 14, padding: '15px 16px', borderRadius: 16, background: '#fffdfa', color: '#302522', border: '1px solid #eadfdb', boxShadow: '0 18px 50px rgba(48,27,38,.18)', opacity: toastState.visible ? 1 : 0, transform: toastState.visible ? 'translateY(0)' : 'translateY(8px)', transition: 'all .2s ease' }}>
            <span style={{ display: 'grid', placeItems: 'center', flex: '0 0 38px', height: 38, borderRadius: 99, background: '#edf3ec', color: '#47734d', fontSize: 18 }}>✓</span>
            <div style={{ flex: 1, minWidth: 0 }}><strong style={{ display: 'block', fontSize: 14 }}>Added to your bag</strong><span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 3, color: '#786963', fontSize: 12 }}>{productName}</span></div>
            <button type="button" onClick={() => { toast.dismiss(toastState.id); router.push('/cart') }} style={{ border: 0, background: 'none', color: '#8b5e70', fontWeight: 600, fontSize: 12, cursor: 'pointer' }}>View bag</button>
        </div>
    ), { position: 'bottom-right', duration: 3600 })
    }

    const updateCartQuantity = async (lineKey, quantity) => {
        setCartItems((current) => {
            const next = { ...current }
            const normalizedQuantity = Math.floor(Number(quantity) || 0)
            if (normalizedQuantity <= 0) delete next[lineKey]
            else if (next[lineKey]) next[lineKey] = { ...next[lineKey], quantity: normalizedQuantity }
            return next
        })
    }

    const getCartCount = () => {
        if (!cartLoaded) return 0
        const totalQuantity = Object.values(cartItems).reduce((total, line) => total + Math.max(0, Math.floor(Number(line?.quantity) || 0)), 0)
        // 商品目录未加载时直接用数量，避免为了角标而下载整份目录。
        if (productsStatus !== 'loaded') return totalQuantity
        return Object.values(cartItems).reduce((total, line) => {
            if (!products.some((product) => String(product._id) === String(line?.productId))) return total
            const quantity = Math.floor(Number(line?.quantity) || 0)
            return total + Math.max(0, quantity)
        }, 0)
    }

    const getCartAmount = () => {
        let totalAmount = 0;
        for (const lineKey in cartItems) {
            const line = cartItems[lineKey]
            const product = products.find((item) => item._id === line?.productId)
            const variant = product?.variants?.find((item) => String(item.id) === line?.variantId)
            const price = getPriceDetails(product || {}, variant).currentPrice || 0
            if (product && line?.quantity > 0) totalAmount += price * line.quantity
        }
        return Math.round(totalAmount * 100) / 100;
    }

    useEffect(() => {
        if (!cartLoaded) return
        if (Object.keys(cartItems).length) ensureProducts()
        // 购物车恢复后才知道是否需要下载目录，因此只在 cartLoaded 变化时判断一次。
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cartLoaded])

    useEffect(() => {
        let lastNavigationFetch = 0
        const fetchNavigation = () => {
            lastNavigationFetch = Date.now()
            fetchStorefrontJSON('/api/storefront/navigation')
            .then((data) => {
                setStorefrontNavigation(data)
                setStorefrontNavigationStatus('loaded')
            })
            .catch(() => {
                setStorefrontNavigationStatus('error')
            })
        }
        const refreshNavigationOnFocus = () => {
            if (Date.now() - lastNavigationFetch >= 5 * 60 * 1000) fetchNavigation()
        }
        fetchNavigation()
        window.addEventListener('focus', refreshNavigationOnFocus)
        return () => window.removeEventListener('focus', refreshNavigationOnFocus)
    }, [])

    const value = {
        currency, router, shippingSettings, homepageSettings, siteSettings, checkoutCountries, shippingEstimate,
        products, productsStatus, fetchProductData, ensureProducts, storefrontNavigation, storefrontNavigationStatus,
        cartItems, setCartItems,
        addToCart, updateCartQuantity,
        getCartCount, getCartAmount
    }

    return (
        <AppContext.Provider value={value}>
            {props.children}
        </AppContext.Provider>
    )
}
