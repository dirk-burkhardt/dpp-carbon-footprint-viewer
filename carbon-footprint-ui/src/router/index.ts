import _ from "lodash"
import { createRouter, createWebHistory, type RouteLocation, type RouteLocationNormalizedLoaded, type RouteLocationRaw } from "vue-router"
import HomeView from "../views/HomeView.vue"

declare module 'vue-router' {
  interface RouteMeta {
    /** Ziel des Zurück-Links in der Brotkrümelleiste */
    back?: null | string | RouteLocationRaw | ((route: RouteLocationNormalizedLoaded | RouteLocation) => RouteLocationRaw)
    /** Label in the breadcrumbs; a function for labels that depend on the route (e.g. the submodel) */
    breadcrumb?: string | ((route: RouteLocationNormalizedLoaded | RouteLocation) => string)
    /** Label of the group the view opens (e.g. "Carbon Footprint" for its overview tab): shown before the
     *  own label and used instead of it when the view appears further left in the breadcrumbs */
    groupBreadcrumb?: string
  }
}

// Names of the submodel tabs (see VisualizationSingle); several submodels of one kind are numbered (nameplate-2)
const SUBMODEL_LABELS: Record<string, string> = {
  "nameplate": "Nameplate",
  "battery-nameplate": "Battery Nameplate",
  "technical-data": "Technical Data",
  "bill-of-materials": "Bill of Materials",
  "documentation": "Documentation",
  "maintenance": "Maintenance",
  "contact-information": "Contact",
  "others": "Others",
}
function submodelLabel(section: string) {
  const number = section.match(/-(\d+)$/)?.[1]
  const label = SUBMODEL_LABELS[number ? section.slice(0, -number.length - 1) : section] ?? "Submodel"
  return number ? `${label} ${number}` : label
}

// Bis auf die Startseite werden Ansichten erst bei Bedarf geladen (kleineres Startpaket)
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: "/",
      name: "home",
      component: HomeView,
      meta: {
        back: null,
        breadcrumb: "Asset Selection"
      }
    },
    {
      path: "/shells/:asset",
      component: () => import("../views/VisualizationSingle.vue"),
      children: [
        {
          path: "/shells/:asset",
          name: "visualization.single",
          component: () => import("@/views/single/AssetOverview.vue"),
          meta: {
            back: "home",
            breadcrumb: "Overview"
          },
        },
        {
          path: "/shells/:asset/carbon-footprint",
          name: "visualization.single.carbon",
          component: () => import("@/views/single/SingleOverview.vue"),
          meta: {
            back: "visualization.single",
            breadcrumb: "Overview",
            groupBreadcrumb: "Carbon Footprint"
          },
        },
        {
          path: "/shells/:asset/lifecycle",
          name: "visualization.single.lifecycle",
          component: () => import("@/views/single/SingleLifeCycle.vue"),
          meta: {
            back: "visualization.single.carbon",
            breadcrumb: "Life Cycle Analysis"
          },
        },
        {
          path: "/shells/:asset/components",
          name: "visualization.single.components",
          component: () => import("@/views/single/SingleComponents.vue"),
          meta: {
            back: "visualization.single.carbon",
            breadcrumb: "Component Analysis"
          },
        },
        {
          path: "/shells/:asset/estimates",
          name: "visualization.single.estimates",
          component: () => import("@/views/single/SingleEstimates.vue"),
          meta: {
            back: "visualization.single.carbon",
            breadcrumb: "Estimates"
          },
        },
        {
          path: "/shells/:asset/submodels/:section",
          name: "visualization.single.submodel",
          component: () => import("@/views/single/SingleSubmodel.vue"),
          meta: {
            back: "visualization.single",
            breadcrumb: (route) => submodelLabel(String(route.params.section ?? ""))
          },
        },
        {
          path: "/shells/:asset/simulation",
          name: "visualization.single.simulation",
          component: () => import("@/views/single/SingleSimulation.vue"),
          meta: {
            back: "visualization.single.components",
            breadcrumb: "Simulation"
          },
        }
      ]
    },
    {
      path: "/about",
      name: "about",
      component: () => import("@/views/AboutView.vue"),
      meta: {
        back: "home",
        breadcrumb: "About"
      }
    },
    {
      // Not linked anywhere; open to everyone who knows the address
      path: "/statistics",
      name: "statistics",
      component: () => import("@/views/StatisticsView.vue"),
      meta: {
        back: "home",
        breadcrumb: "Statistics"
      }
    },
    {
      path: "/licenses",
      name: "licenses",
      component: () => import("@/views/LicensesView.vue"),
      meta: {
        back: "home",
        breadcrumb: "Licenses"
      }
    },
    {
      path: "/dual/:first/:second",
      name: "visualization.dual",
      component: () => import("../views/VisualizationDual.vue"),
      meta: {
        back: "home",
        breadcrumb: "Carbon Footprint Compare"
      }
    },
    {
      path: "/shells/:assets+",
      name: "visualization.multi",
      component: () => import("../views/VisualizationMulti.vue"),
      meta: {
        back: "home",
        breadcrumb: "Overview of Multiple Assets"
      },
      beforeEnter: (to, from, next) => {
        if (to.params.assets.length < 3) {
          console.error(`Parameter "assets" is required at least three times for route visualization.multi.`);
          next(false);
        } else {
          next();
        }
      }
    },
    {
      path: "/datasheet/:assets+",
      name: "datasheet",
      component: () => import("@/views/DatasheetComparison.vue"),
      meta: {
        back: "home",
        breadcrumb: "Data Sheet"
      }
      /*
      meta: {
        back: (r) => ({ name: "visualization.single", params: { asset: r.params.assets[0] }}),
        breadcrumb: "Datasheet"
      },
       */
    },
  ],
})

const guardHashIfEmpty = true;
const guardParameters = ["preload", "simulationChanges"];
router.beforeEach(async (to, from) => {
  let hashChanged = false;
  if (guardHashIfEmpty && from.hash && to.hash.length === 0) {
    if (to.fullPath.split("#")[0] !== from.fullPath.split("#")[0]) {
      to.hash = from.hash;
      hashChanged = true;
    }
  }
  // Only allow to remove values from param preload if that's the only param being edited
  // because we might need all preloaded assets to build references between assets.
  for (const param of guardParameters) {
    const fromParam = typeof from.query[param] === "string" ? [from.query[param]] : from.query[param] || [];
    const toParam = typeof to.query[param] === "string" ? [to.query[param]] : to.query[param] || [];
    if (
      (to.hash !== from.hash ||
        to.name !== from.name ||
        !_.isEqual(to.params, from.params) ||
        // Check all query params except preload if they changed
        Object.entries(from.query)
          .filter(([k]) => k !== param)
          .every(([k, v]) => !_.isEqual(to.query[k], v)
          ))
      && _.difference(fromParam, toParam).length > 0
    ) {
      to.query[param] = _.compact(_.uniq([toParam, fromParam].flat()));
      return to;
    }
  }
  if (hashChanged) {
    return to;
  }
})

export default router
