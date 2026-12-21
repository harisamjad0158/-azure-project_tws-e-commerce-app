terraform {
  backend "azurerm" {
    resource_group_name  = "rg-easyshop-tfstate"
    storage_account_name = "steasyshopeussivj1"
    container_name       = "tfstate"
    key                  = "easyshop-dev.tfstate"

    use_azuread_auth = true
    use_cli          = true
  }
}
